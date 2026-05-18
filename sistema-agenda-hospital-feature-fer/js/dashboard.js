console.log("dashboard.js v5 cargado");

const TIEMPO_MAXIMO_INACTIVIDAD_MS = 60 * 60 * 1000; // 1 hora
// Para prueba rápida usa temporalmente:
// const TIEMPO_MAXIMO_INACTIVIDAD_MS = 60 * 1000; // 1 minuto

const CLAVE_ULTIMA_ACTIVIDAD = "ris_ultima_actividad";
let temporizadorInactividad = null;
let cerrandoPorInactividad = false;

document.addEventListener("DOMContentLoaded", function () {
    validarSesion();

    const btnLogout = document.getElementById("btnLogout");

    if (btnLogout) {
        btnLogout.addEventListener("click", cerrarSesion);
    }

    inicializarControlInactividad();
});

async function validarSesion() {
    try {
        const respuesta = await fetch("../api/session.php", {
            method: "GET",
            cache: "no-store"
        });

        const resultado = await respuesta.json();

        if (!resultado.success) {
            localStorage.removeItem(CLAVE_ULTIMA_ACTIVIDAD);

            if (resultado.codigo === "sesion_expirada") {
                alert("La sesión ha expirado por inactividad. Inicie sesión nuevamente.");
            }

            window.location.href = "../index.html";
            return;
        }

        const usuario = resultado.usuario;

        document.getElementById("nombreUsuario").textContent = usuario.nombre;
        document.getElementById("rolUsuario").textContent = usuario.rol;

        cargarMenuPorRol(usuario.rol);

    } catch (error) {
        console.error("Error al validar sesión:", error);
        localStorage.removeItem(CLAVE_ULTIMA_ACTIVIDAD);
        window.location.href = "../index.html";
    }
}

function inicializarControlInactividad() {
    const ahora = Date.now();
    const ultimaActividadGuardada = Number(localStorage.getItem(CLAVE_ULTIMA_ACTIVIDAD));

    if (!ultimaActividadGuardada || isNaN(ultimaActividadGuardada)) {
        localStorage.setItem(CLAVE_ULTIMA_ACTIVIDAD, ahora.toString());
    }

    const eventosActividad = [
        "click",
        "keydown",
        "mousemove",
        "mousedown",
        "scroll",
        "touchstart"
    ];

    eventosActividad.forEach(function (evento) {
        document.addEventListener(evento, registrarActividadUsuario, {
            passive: true
        });
    });

    programarVerificacionInactividad();
}

function registrarActividadUsuario() {
    if (cerrandoPorInactividad) {
        return;
    }

    const ahora = Date.now();
    const ultimaActividad = Number(localStorage.getItem(CLAVE_ULTIMA_ACTIVIDAD)) || ahora;
    const tiempoInactivo = ahora - ultimaActividad;

    if (tiempoInactivo >= TIEMPO_MAXIMO_INACTIVIDAD_MS) {
        cerrarSesionPorInactividad();
        return;
    }

    localStorage.setItem(CLAVE_ULTIMA_ACTIVIDAD, ahora.toString());
    programarVerificacionInactividad();
}

function programarVerificacionInactividad() {
    clearTimeout(temporizadorInactividad);

    const ahora = Date.now();
    const ultimaActividad = Number(localStorage.getItem(CLAVE_ULTIMA_ACTIVIDAD)) || ahora;
    const tiempoInactivo = ahora - ultimaActividad;
    const tiempoRestante = TIEMPO_MAXIMO_INACTIVIDAD_MS - tiempoInactivo;

    if (tiempoRestante <= 0) {
        cerrarSesionPorInactividad();
        return;
    }

    temporizadorInactividad = setTimeout(function () {
        cerrarSesionPorInactividad();
    }, tiempoRestante);
}

async function cerrarSesionPorInactividad() {
    if (cerrandoPorInactividad) {
        return;
    }

    cerrandoPorInactividad = true;
    clearTimeout(temporizadorInactividad);

    try {
        await fetch("../api/logout.php", {
            method: "POST",
            cache: "no-store"
        });
    } catch (error) {
        console.error("Error al cerrar sesión por inactividad:", error);
    }

    localStorage.removeItem(CLAVE_ULTIMA_ACTIVIDAD);

    alert("La sesión se cerró por inactividad. Inicie sesión nuevamente.");
    window.location.href = "../index.html";
}

function cargarMenuPorRol(rol) {
    const menuRol = document.getElementById("menuRol");
    menuRol.innerHTML = "";

    let opciones = [];

    if (rol === "Admin") {
        opciones = [
            {
                titulo: "Agendamiento",
                descripcion: "Crear y consultar citas de imagenología.",
                url: "agendamiento.html"
            },
            {
                titulo: "Pacientes",
                descripcion: "Registrar y buscar pacientes.",
                url: "pacientes.html"
            },
            {
                titulo: "Estudios",
                descripcion: "Administrar el catálogo de estudios.",
                url: "estudios.html"
            },
            {
                titulo: "Usuarios",
                descripcion: "Crear usuarios y asignar roles del sistema.",
                url: "usuarios.html"
            },
            {
                titulo: "Caja",
                descripcion: "Visualizar citas para cobro.",
                url: "caja.html"
            },
            {
                titulo: "Imagenología",
                descripcion: "Gestionar estudios y estados de atención.",
                url: "imagenologia.html"
            }
        ];

    } else if (rol === "Recepcion") {
        opciones = [
            {
                titulo: "Agendamiento",
                descripcion: "Crear citas para pacientes.",
                url: "agendamiento.html"
            },
            {
                titulo: "Pacientes",
                descripcion: "Registrar y buscar pacientes.",
                url: "pacientes.html"
            }
        ];

    } else if (rol === "Caja") {
        opciones = [
            {
                titulo: "Caja",
                descripcion: "Consultar citas para cobro.",
                url: "caja.html"
            }
        ];

    } else if (rol === "Imagenologia") {
        opciones = [
            {
                titulo: "Imagenología",
                descripcion: "Visualizar estudios y actualizar estados.",
                url: "imagenologia.html"
            }
        ];

    } else {
        opciones = [
            {
                titulo: "Sin opciones disponibles",
                descripcion: "El rol del usuario no tiene menú asignado.",
                url: "#"
            }
        ];
    }

    opciones.forEach(function (opcion) {
        const enlace = document.createElement("a");
        enlace.href = opcion.url;
        enlace.className = "menu-item";

        enlace.innerHTML = `
            <h3>${opcion.titulo}</h3>
            <p>${opcion.descripcion}</p>
        `;

        menuRol.appendChild(enlace);
    });
}

async function cerrarSesion() {
    try {
        const respuesta = await fetch("../api/logout.php", {
            method: "POST",
            cache: "no-store"
        });

        const resultado = await respuesta.json();

        localStorage.removeItem(CLAVE_ULTIMA_ACTIVIDAD);

        if (resultado.success) {
            window.location.href = "../index.html";
        } else {
            alert("No se pudo cerrar la sesión.");
        }

    } catch (error) {
        console.error("Error al cerrar sesión:", error);
        alert("Error de conexión al cerrar sesión.");
    }
}