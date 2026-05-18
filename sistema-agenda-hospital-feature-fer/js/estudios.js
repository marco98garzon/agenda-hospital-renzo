let estudiosRegistrados = [];

document.addEventListener("DOMContentLoaded", async function () {
    const sesionValida = await validarSesionEstudios();

    if (sesionValida) {
        configurarEventosEstudios();
        cargarEstudios();
    }
});

async function validarSesionEstudios() {
    try {
        const respuesta = await fetch("../api/session.php", {
            method: "GET",
            cache: "no-store"
        });

        const resultado = await respuesta.json();

        if (!resultado.success) {
            window.location.href = "../index.html";
            return false;
        }

        if (resultado.usuario.rol !== "Admin") {
            alert("No tiene permisos para acceder al módulo de estudios.");
            window.location.href = "dashboard.html";
            return false;
        }

        return true;

    } catch (error) {
        console.error("Error al validar sesión:", error);
        window.location.href = "../index.html";
        return false;
    }
}

function configurarEventosEstudios() {
    const btnLogout = document.getElementById("btnLogout");
    const btnLimpiar = document.getElementById("btnLimpiar");
    const formEstudio = document.getElementById("formEstudio");
    const areaEstudio = document.getElementById("areaEstudio");

    btnLogout.addEventListener("click", cerrarSesion);

    btnLimpiar.addEventListener("click", function () {
        limpiarFormularioEstudio(true);
    });

    areaEstudio.addEventListener("change", function () {
        const mensaje = document.getElementById("mensajeEstudio");

        if (areaEstudio.value === "Rayos X") {
            mensaje.textContent = "Aviso: No se realizan panorámicas dentales ni odontológicas.";
            mensaje.className = "mensaje error form-full";
        } else {
            mensaje.textContent = "";
            mensaje.className = "mensaje form-full";
        }
    });

    formEstudio.addEventListener("submit", function (e) {
        e.preventDefault();
        guardarEstudio();
    });
}

async function cargarEstudios() {
    const tablaEstudios = document.getElementById("tablaEstudios");

    tablaEstudios.innerHTML = `
        <tr>
            <td colspan="5">Cargando estudios...</td>
        </tr>
    `;

    try {
        const respuesta = await fetch("../api/estudios_listar.php", {
            method: "GET",
            cache: "no-store"
        });

        const resultado = await respuesta.json();

        if (!resultado.success) {
            tablaEstudios.innerHTML = `
                <tr>
                    <td colspan="5">${resultado.mensaje}</td>
                </tr>
            `;
            return;
        }

        estudiosRegistrados = resultado.estudios;
        mostrarEstudiosEnTabla(estudiosRegistrados);

    } catch (error) {
        console.error("Error al cargar estudios:", error);

        tablaEstudios.innerHTML = `
            <tr>
                <td colspan="5">Error de conexión al cargar los estudios.</td>
            </tr>
        `;
    }
}

function mostrarEstudiosEnTabla(estudios) {
    const tablaEstudios = document.getElementById("tablaEstudios");

    if (estudios.length === 0) {
        tablaEstudios.innerHTML = `
            <tr>
                <td colspan="5">No existen estudios registrados.</td>
            </tr>
        `;
        return;
    }

    tablaEstudios.innerHTML = "";

    estudios.forEach(function (estudio) {
        const fila = document.createElement("tr");

        const estadoActivo = Number(estudio.activo) === 1;
        const estadoTexto = estadoActivo ? "Activo" : "Inactivo";
        const estadoClase = estadoActivo ? "estado-activo" : "estado-inactivo";
        const textoBotonEstado = estadoActivo ? "Desactivar" : "Activar";

        const tdNombre = document.createElement("td");
        tdNombre.textContent = estudio.nombre;

        const tdArea = document.createElement("td");
        tdArea.textContent = estudio.area;

        const tdDuracion = document.createElement("td");
        tdDuracion.textContent = `${estudio.duracion_base_min} min`;

        const tdEstado = document.createElement("td");
        const spanEstado = document.createElement("span");
        spanEstado.textContent = estadoTexto;
        spanEstado.className = estadoClase;
        tdEstado.appendChild(spanEstado);

        const tdAcciones = document.createElement("td");
        tdAcciones.className = "acciones-tabla";

        const btnEditar = document.createElement("button");
        btnEditar.type = "button";
        btnEditar.className = "btn-tabla";
        btnEditar.textContent = "Editar";
        btnEditar.addEventListener("click", function () {
            cargarEstudioEnFormulario(estudio.id);
        });

        const btnEstado = document.createElement("button");
        btnEstado.type = "button";
        btnEstado.className = estadoActivo ? "btn-tabla btn-warning" : "btn-tabla btn-success";
        btnEstado.textContent = textoBotonEstado;
        btnEstado.addEventListener("click", function () {
            cambiarEstadoEstudio(estudio.id, textoBotonEstado);
        });

        const btnEliminar = document.createElement("button");
        btnEliminar.type = "button";
        btnEliminar.className = "btn-tabla btn-danger";
        btnEliminar.textContent = "Eliminar";
        btnEliminar.addEventListener("click", function () {
            eliminarEstudio(estudio.id, estudio.nombre);
        });

        tdAcciones.appendChild(btnEditar);
        tdAcciones.appendChild(btnEstado);
        tdAcciones.appendChild(btnEliminar);

        fila.appendChild(tdNombre);
        fila.appendChild(tdArea);
        fila.appendChild(tdDuracion);
        fila.appendChild(tdEstado);
        fila.appendChild(tdAcciones);

        tablaEstudios.appendChild(fila);
    });
}

function cargarEstudioEnFormulario(id) {
    const estudio = estudiosRegistrados.find(function (item) {
        return Number(item.id) === Number(id);
    });

    if (!estudio) {
        alert("No se encontró el estudio seleccionado.");
        return;
    }

    document.getElementById("estudioId").value = estudio.id;
    document.getElementById("nombreEstudio").value = estudio.nombre;
    document.getElementById("areaEstudio").value = estudio.area;
    document.getElementById("duracionBase").value = estudio.duracion_base_min;

    const mensaje = document.getElementById("mensajeEstudio");

    if (estudio.area === "Rayos X") {
        mensaje.textContent = "Estudio cargado. Aviso: No se realizan panorámicas dentales ni odontológicas.";
        mensaje.className = "mensaje error form-full";
    } else {
        mensaje.textContent = "Estudio cargado en el formulario. Puede modificarlo y guardar los cambios.";
        mensaje.className = "mensaje correcto form-full";
    }

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

async function guardarEstudio() {
    const id = document.getElementById("estudioId").value.trim();
    const nombre = document.getElementById("nombreEstudio").value.trim();
    const area = document.getElementById("areaEstudio").value;
    const duracionBase = document.getElementById("duracionBase").value;
    const mensaje = document.getElementById("mensajeEstudio");

    if (nombre === "" || area === "" || duracionBase === "") {
        mensaje.textContent = "Complete todos los campos obligatorios.";
        mensaje.className = "mensaje error form-full";
        return;
    }

    if (Number(duracionBase) <= 0) {
        mensaje.textContent = "La duración debe ser mayor a cero.";
        mensaje.className = "mensaje error form-full";
        return;
    }

    mensaje.textContent = "Guardando estudio...";
    mensaje.className = "mensaje form-full";

    try {
        const respuesta = await fetch("../api/estudios_guardar.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                id: id,
                nombre: nombre,
                area: area,
                duracion_base_min: duracionBase
            })
        });

        const resultado = await respuesta.json();

        if (resultado.success) {
            limpiarFormularioEstudio(false);
            await cargarEstudios();

            mensaje.textContent = resultado.mensaje;
            mensaje.className = "mensaje correcto form-full";

        } else {
            mensaje.textContent = resultado.mensaje;
            mensaje.className = "mensaje error form-full";
        }

    } catch (error) {
        console.error("Error al guardar estudio:", error);
        mensaje.textContent = "Error de conexión al guardar el estudio.";
        mensaje.className = "mensaje error form-full";
    }
}

async function cambiarEstadoEstudio(id, accionTexto) {
    const confirmar = confirm(`¿Está seguro de ${accionTexto.toLowerCase()} este estudio?`);

    if (!confirmar) {
        return;
    }

    const mensaje = document.getElementById("mensajeEstudio");
    mensaje.textContent = "Actualizando estado del estudio...";
    mensaje.className = "mensaje form-full";

    try {
        const respuesta = await fetch("../api/estudios_cambiar_estado.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                id: id
            })
        });

        const resultado = await respuesta.json();

        if (resultado.success) {
            limpiarFormularioEstudio(false);
            await cargarEstudios();

            mensaje.textContent = resultado.mensaje;
            mensaje.className = "mensaje correcto form-full";
        } else {
            mensaje.textContent = resultado.mensaje;
            mensaje.className = "mensaje error form-full";
        }

    } catch (error) {
        console.error("Error al cambiar estado:", error);
        mensaje.textContent = "Error de conexión al cambiar el estado del estudio.";
        mensaje.className = "mensaje error form-full";
    }
}

async function eliminarEstudio(id, nombre) {
    const confirmar = confirm(
        `¿Está seguro de eliminar el estudio "${nombre}"?\n\n` +
        "Solo se eliminará si no tiene citas asociadas. Si ya fue usado en citas, deberá desactivarlo."
    );

    if (!confirmar) {
        return;
    }

    const mensaje = document.getElementById("mensajeEstudio");
    mensaje.textContent = "Eliminando estudio...";
    mensaje.className = "mensaje form-full";

    try {
        const respuesta = await fetch("../api/estudios_eliminar.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                id: id
            })
        });

        const resultado = await respuesta.json();

        if (resultado.success) {
            limpiarFormularioEstudio(false);
            await cargarEstudios();

            mensaje.textContent = resultado.mensaje;
            mensaje.className = "mensaje correcto form-full";
        } else {
            mensaje.textContent = resultado.mensaje;
            mensaje.className = "mensaje error form-full";
        }

    } catch (error) {
        console.error("Error al eliminar estudio:", error);
        mensaje.textContent = "Error de conexión al eliminar el estudio.";
        mensaje.className = "mensaje error form-full";
    }
}

function limpiarFormularioEstudio(limpiarMensaje = true) {
    document.getElementById("estudioId").value = "";
    document.getElementById("nombreEstudio").value = "";
    document.getElementById("areaEstudio").value = "";
    document.getElementById("duracionBase").value = "";

    if (limpiarMensaje) {
        const mensaje = document.getElementById("mensajeEstudio");
        mensaje.textContent = "";
        mensaje.className = "mensaje form-full";
    }
}

async function cerrarSesion() {
    try {
        const respuesta = await fetch("../api/logout.php", {
            method: "POST"
        });

        const resultado = await respuesta.json();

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