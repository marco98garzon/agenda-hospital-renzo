console.log("usuarios.js cargado");

let usuariosActuales = [];

document.addEventListener("DOMContentLoaded", async function () {
    const sesionValida = await validarSesionUsuarios();

    if (sesionValida) {
        configurarEventosUsuarios();
        await cargarUsuarios();
    }
});

async function validarSesionUsuarios() {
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
            alert("Solo el administrador puede acceder a Usuarios y roles.");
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

function configurarEventosUsuarios() {
    document.getElementById("btnLogout").addEventListener("click", cerrarSesion);
    document.getElementById("formUsuario").addEventListener("submit", guardarUsuario);
    document.getElementById("btnLimpiarFormulario").addEventListener("click", limpiarFormularioUsuario);
    document.getElementById("btnRecargarUsuarios").addEventListener("click", cargarUsuarios);
}

async function cargarUsuarios() {
    const tabla = document.getElementById("tablaUsuarios");

    tabla.innerHTML = `
        <tr>
            <td colspan="8">Cargando usuarios...</td>
        </tr>
    `;

    try {
        const respuesta = await fetch("../api/usuarios_listar.php", {
            method: "GET",
            cache: "no-store"
        });

        const resultado = await respuesta.json();

        if (!resultado.success) {
            tabla.innerHTML = `
                <tr>
                    <td colspan="8">${escaparHTML(resultado.mensaje)}</td>
                </tr>
            `;
            return;
        }

        usuariosActuales = resultado.usuarios || [];
        renderizarUsuarios();

    } catch (error) {
        console.error("Error al cargar usuarios:", error);

        tabla.innerHTML = `
            <tr>
                <td colspan="8">Error de conexión al cargar usuarios.</td>
            </tr>
        `;
    }
}

function renderizarUsuarios() {
    const tabla = document.getElementById("tablaUsuarios");

    if (!usuariosActuales || usuariosActuales.length === 0) {
        tabla.innerHTML = `
            <tr>
                <td colspan="8">No existen usuarios registrados.</td>
            </tr>
        `;
        return;
    }

    tabla.innerHTML = "";

    usuariosActuales.forEach(function (usuario) {
        const fila = document.createElement("tr");
        const nombreCompleto = `${usuario.nombres || ""} ${usuario.apellidos || ""}`.trim();
        const activo = Number(usuario.activo) === 1;

        fila.innerHTML = `
            <td>${escaparHTML(usuario.cedula)}</td>
            <td>${escaparHTML(nombreCompleto)}</td>
            <td>${escaparHTML(usuario.usuario)}</td>
            <td>${escaparHTML(usuario.rol)}</td>
            <td>${escaparHTML(usuario.celular || "No registrado")}</td>
            <td>${escaparHTML(usuario.correo || "No registrado")}</td>
            <td>
                <span class="${activo ? "estado-activo" : "estado-inactivo"}">
                    ${activo ? "Activo" : "Inactivo"}
                </span>
            </td>
            <td></td>
        `;

        const tdAcciones = fila.querySelector("td:last-child");

        const btnEditar = document.createElement("button");
        btnEditar.type = "button";
        btnEditar.className = "btn-tabla";
        btnEditar.textContent = "Editar";
        btnEditar.addEventListener("click", function () {
            cargarUsuarioEnFormulario(usuario);
        });

        const btnEstado = document.createElement("button");
        btnEstado.type = "button";
        btnEstado.className = activo ? "btn-tabla btn-tabla-danger" : "btn-tabla";
        btnEstado.textContent = activo ? "Desactivar" : "Activar";
        btnEstado.addEventListener("click", function () {
            cambiarEstadoUsuario(usuario.cedula, activo ? 0 : 1);
        });

        const btnReset = document.createElement("button");
        btnReset.type = "button";
        btnReset.className = "btn-tabla btn-tabla-warning";
        btnReset.textContent = "Reset clave";
        btnReset.addEventListener("click", function () {
            resetearPassword(usuario.cedula, nombreCompleto);
        });

        tdAcciones.appendChild(btnEditar);
        tdAcciones.appendChild(btnEstado);
        tdAcciones.appendChild(btnReset);

        tabla.appendChild(fila);
    });
}

async function guardarUsuario(e) {
    e.preventDefault();

    const mensaje = document.getElementById("mensajeUsuarios");

    const datos = {
        cedula: document.getElementById("cedulaUsuario").value.trim(),
        nombres: document.getElementById("nombresUsuario").value.trim(),
        apellidos: document.getElementById("apellidosUsuario").value.trim(),
        celular: document.getElementById("celularUsuario").value.trim(),
        correo: document.getElementById("correoUsuario").value.trim(),
        usuario: document.getElementById("usuarioSistema").value.trim(),
        contrasena: document.getElementById("contrasenaUsuario").value.trim(),
        rol: document.getElementById("rolUsuario").value,
        activo: Number(document.getElementById("activoUsuario").value)
    };

    if (!/^\d{10}$/.test(datos.cedula)) {
        mostrarMensaje("La cédula debe tener 10 dígitos.", "error");
        return;
    }

    if (datos.nombres === "" || datos.apellidos === "" || datos.usuario === "" || datos.rol === "") {
        mostrarMensaje("Complete los campos obligatorios.", "error");
        return;
    }

    mensaje.textContent = "Guardando usuario...";
    mensaje.className = "mensaje";

    try {
        const respuesta = await fetch("../api/usuarios_guardar.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(datos)
        });

        const resultado = await respuesta.json();

        if (resultado.success) {
            mostrarMensaje(resultado.mensaje, "correcto");
            limpiarFormularioUsuario();
            await cargarUsuarios();
        } else {
            mostrarMensaje(resultado.mensaje, "error");
        }

    } catch (error) {
        console.error("Error al guardar usuario:", error);
        mostrarMensaje("Error de conexión al guardar usuario.", "error");
    }
}

function cargarUsuarioEnFormulario(usuario) {
    document.getElementById("tituloFormulario").textContent = "Editar usuario";

    document.getElementById("cedulaUsuario").value = usuario.cedula;
    document.getElementById("cedulaUsuario").readOnly = true;

    document.getElementById("nombresUsuario").value = usuario.nombres || "";
    document.getElementById("apellidosUsuario").value = usuario.apellidos || "";
    document.getElementById("celularUsuario").value = usuario.celular || "";
    document.getElementById("correoUsuario").value = usuario.correo || "";
    document.getElementById("usuarioSistema").value = usuario.usuario || "";
    document.getElementById("contrasenaUsuario").value = "";
    document.getElementById("rolUsuario").value = usuario.rol || "";
    document.getElementById("activoUsuario").value = Number(usuario.activo) === 1 ? "1" : "0";

    document.getElementById("ayudaPassword").textContent = "Deje vacío si no desea cambiar la contraseña.";

    mostrarMensaje("Usuario cargado para edición.", "");
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function limpiarFormularioUsuario() {
    document.getElementById("tituloFormulario").textContent = "Nuevo usuario";

    document.getElementById("formUsuario").reset();
    document.getElementById("cedulaUsuario").readOnly = false;
    document.getElementById("activoUsuario").value = "1";
    document.getElementById("ayudaPassword").textContent = "Obligatoria al crear. Opcional al editar.";

    mostrarMensaje("", "");
}

async function cambiarEstadoUsuario(cedula, nuevoEstado) {
    const texto = nuevoEstado === 1 ? "activar" : "desactivar";

    const confirmar = confirm(`¿Está seguro de ${texto} este usuario?`);

    if (!confirmar) {
        return;
    }

    try {
        const respuesta = await fetch("../api/usuarios_cambiar_estado.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                cedula: cedula,
                activo: nuevoEstado
            })
        });

        const resultado = await respuesta.json();

        if (resultado.success) {
            mostrarMensaje(resultado.mensaje, "correcto");
            await cargarUsuarios();
        } else {
            mostrarMensaje(resultado.mensaje, "error");
        }

    } catch (error) {
        console.error("Error al cambiar estado:", error);
        mostrarMensaje("Error de conexión al cambiar estado.", "error");
    }
}

async function resetearPassword(cedula, nombreCompleto) {
    const nueva = prompt(`Ingrese la nueva contraseña para ${nombreCompleto}:`);

    if (nueva === null) {
        return;
    }

    if (nueva.trim().length < 6) {
        mostrarMensaje("La contraseña debe tener al menos 6 caracteres.", "error");
        return;
    }

    const repetir = prompt("Repita la nueva contraseña:");

    if (repetir === null) {
        return;
    }

    if (nueva !== repetir) {
        mostrarMensaje("Las contraseñas no coinciden.", "error");
        return;
    }

    try {
        const respuesta = await fetch("../api/usuarios_reset_password.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                cedula: cedula,
                nueva_contrasena: nueva
            })
        });

        const resultado = await respuesta.json();

        if (resultado.success) {
            mostrarMensaje(resultado.mensaje, "correcto");
        } else {
            mostrarMensaje(resultado.mensaje, "error");
        }

    } catch (error) {
        console.error("Error al resetear contraseña:", error);
        mostrarMensaje("Error de conexión al resetear contraseña.", "error");
    }
}

function mostrarMensaje(texto, tipo) {
    const mensaje = document.getElementById("mensajeUsuarios");

    mensaje.textContent = texto || "";
    mensaje.className = tipo ? `mensaje ${tipo}` : "mensaje";
}

function escaparHTML(texto) {
    return String(texto ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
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