document.addEventListener("DOMContentLoaded", async function () {
    const sesionValida = await validarSesionPacientes();

    if (sesionValida) {
        configurarEventosPacientes();
    }
});

async function validarSesionPacientes() {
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

        const rol = resultado.usuario.rol;

        if (rol !== "Admin" && rol !== "Recepcion") {
            alert("No tiene permisos para acceder al módulo de pacientes.");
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

function configurarEventosPacientes() {
    const btnLogout = document.getElementById("btnLogout");
    const btnLimpiarPaciente = document.getElementById("btnLimpiarPaciente");
    const btnBuscarPaciente = document.getElementById("btnBuscarPaciente");
    const btnEliminarPaciente = document.getElementById("btnEliminarPaciente");
    const formPaciente = document.getElementById("formPaciente");
    const buscarIdentificacion = document.getElementById("buscarIdentificacion");

    btnLogout.addEventListener("click", cerrarSesion);
    btnLimpiarPaciente.addEventListener("click", limpiarFormularioPaciente);
    btnBuscarPaciente.addEventListener("click", buscarPaciente);
    btnEliminarPaciente.addEventListener("click", eliminarPaciente);

    buscarIdentificacion.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
            e.preventDefault();
            buscarPaciente();
        }
    });

    formPaciente.addEventListener("submit", function (e) {
        e.preventDefault();
        guardarPaciente();
    });
}

async function buscarPaciente() {
    const identificacion = document.getElementById("buscarIdentificacion").value.trim();
    const mensajeBusqueda = document.getElementById("mensajeBusqueda");

    if (identificacion === "") {
        mensajeBusqueda.textContent = "Ingrese una identificación para buscar.";
        mensajeBusqueda.className = "mensaje error";
        return;
    }

    mensajeBusqueda.textContent = "Buscando paciente...";
    mensajeBusqueda.className = "mensaje";

    try {
        const respuesta = await fetch(`../api/pacientes_buscar.php?identificacion=${encodeURIComponent(identificacion)}`, {
            method: "GET",
            cache: "no-store"
        });

        const resultado = await respuesta.json();

        if (!resultado.success) {
            mensajeBusqueda.textContent = resultado.mensaje;
            mensajeBusqueda.className = "mensaje error";
            return;
        }

        if (!resultado.existe) {
            limpiarFormularioPaciente(false);

            document.getElementById("identificacionPaciente").value = identificacion;
            seleccionarTipoIdentificacion("Cédula");

            document.getElementById("btnGuardarPaciente").textContent = "Guardar paciente";
            document.getElementById("btnEliminarPaciente").style.display = "none";

            mensajeBusqueda.textContent = resultado.mensaje;
            mensajeBusqueda.className = "mensaje error";
            return;
        }

        cargarPacienteEnFormulario(resultado.paciente);

        mensajeBusqueda.textContent = "Paciente encontrado y cargado en el formulario.";
        mensajeBusqueda.className = "mensaje correcto";

    } catch (error) {
        console.error("Error al buscar paciente:", error);
        mensajeBusqueda.textContent = "Error de conexión al buscar el paciente.";
        mensajeBusqueda.className = "mensaje error";
    }
}

function cargarPacienteEnFormulario(paciente) {
    seleccionarTipoIdentificacion(paciente.tipo_identificacion);

    document.getElementById("identificacionPaciente").value = paciente.identificacion || "";
    document.getElementById("nombresPaciente").value = paciente.nombres || "";
    document.getElementById("apellidosPaciente").value = paciente.apellidos || "";
    document.getElementById("telefonoPaciente").value = paciente.telefono || "";
    document.getElementById("fechaNacimiento").value = paciente.fecha_nacimiento || "";
    document.getElementById("observacionesPaciente").value = paciente.observaciones || "";

    document.getElementById("btnGuardarPaciente").textContent = "Actualizar paciente";
    document.getElementById("btnEliminarPaciente").style.display = "inline-block";

    const mensajePaciente = document.getElementById("mensajePaciente");
    mensajePaciente.textContent = "Paciente cargado. Puede modificar los datos y presionar Actualizar paciente.";
    mensajePaciente.className = "mensaje correcto form-full";
}

/*
    Esta función corrige el problema del select.
    A veces la base puede devolver "Cedula" y el HTML tiene "Cédula".
    Por eso hacemos una selección flexible.
*/
function seleccionarTipoIdentificacion(valor) {
    const select = document.getElementById("tipoIdentificacion");

    if (!valor) {
        select.value = "";
        return;
    }

    const valorNormalizado = normalizarTexto(valor);

    for (const option of select.options) {
        if (normalizarTexto(option.value) === valorNormalizado) {
            select.value = option.value;
            return;
        }
    }

    select.value = "";
}

function normalizarTexto(texto) {
    return String(texto)
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

async function guardarPaciente() {
    const tipoIdentificacion = document.getElementById("tipoIdentificacion").value;
    const identificacion = document.getElementById("identificacionPaciente").value.trim();
    const nombres = document.getElementById("nombresPaciente").value.trim();
    const apellidos = document.getElementById("apellidosPaciente").value.trim();
    const telefono = document.getElementById("telefonoPaciente").value.trim();
    const fechaNacimiento = document.getElementById("fechaNacimiento").value;
    const observaciones = document.getElementById("observacionesPaciente").value.trim();

    const mensajePaciente = document.getElementById("mensajePaciente");

    if (tipoIdentificacion === "" || identificacion === "" || nombres === "" || apellidos === "") {
        mensajePaciente.textContent = "Complete los campos obligatorios.";
        mensajePaciente.className = "mensaje error form-full";
        return;
    }

    mensajePaciente.textContent = "Guardando paciente...";
    mensajePaciente.className = "mensaje form-full";

    try {
        const respuesta = await fetch("../api/pacientes_guardar.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                tipo_identificacion: tipoIdentificacion,
                identificacion: identificacion,
                nombres: nombres,
                apellidos: apellidos,
                telefono: telefono,
                fecha_nacimiento: fechaNacimiento,
                observaciones: observaciones
            })
        });

        const resultado = await respuesta.json();

        if (resultado.success) {
            mensajePaciente.textContent = resultado.mensaje;
            mensajePaciente.className = "mensaje correcto form-full";

            document.getElementById("buscarIdentificacion").value = identificacion;
            document.getElementById("btnGuardarPaciente").textContent = "Actualizar paciente";
            document.getElementById("btnEliminarPaciente").style.display = "inline-block";

        } else {
            mensajePaciente.textContent = resultado.mensaje;
            mensajePaciente.className = "mensaje error form-full";
        }

    } catch (error) {
        console.error("Error al guardar paciente:", error);
        mensajePaciente.textContent = "Error de conexión al guardar el paciente.";
        mensajePaciente.className = "mensaje error form-full";
    }
}

async function eliminarPaciente() {
    const identificacion = document.getElementById("identificacionPaciente").value.trim();
    const mensajePaciente = document.getElementById("mensajePaciente");

    if (identificacion === "") {
        mensajePaciente.textContent = "No hay un paciente seleccionado para eliminar.";
        mensajePaciente.className = "mensaje error form-full";
        return;
    }

    const confirmar = confirm(
        `¿Está seguro de eliminar el paciente con identificación ${identificacion}?\n\n` +
        "Solo se eliminará si no tiene citas asociadas."
    );

    if (!confirmar) {
        return;
    }

    mensajePaciente.textContent = "Eliminando paciente...";
    mensajePaciente.className = "mensaje form-full";

    try {
        const respuesta = await fetch("../api/pacientes_eliminar.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                identificacion: identificacion
            })
        });

        const resultado = await respuesta.json();

        if (resultado.success) {
            limpiarFormularioPaciente(true);

            mensajePaciente.textContent = resultado.mensaje;
            mensajePaciente.className = "mensaje correcto form-full";
        } else {
            mensajePaciente.textContent = resultado.mensaje;
            mensajePaciente.className = "mensaje error form-full";
        }

    } catch (error) {
        console.error("Error al eliminar paciente:", error);
        mensajePaciente.textContent = "Error de conexión al eliminar el paciente.";
        mensajePaciente.className = "mensaje error form-full";
    }
}

function limpiarFormularioPaciente(limpiarBusqueda = true) {
    document.getElementById("tipoIdentificacion").value = "";
    document.getElementById("identificacionPaciente").value = "";
    document.getElementById("nombresPaciente").value = "";
    document.getElementById("apellidosPaciente").value = "";
    document.getElementById("telefonoPaciente").value = "";
    document.getElementById("fechaNacimiento").value = "";
    document.getElementById("observacionesPaciente").value = "";

    document.getElementById("btnGuardarPaciente").textContent = "Guardar paciente";
    document.getElementById("btnEliminarPaciente").style.display = "none";

    document.getElementById("mensajePaciente").textContent = "";
    document.getElementById("mensajePaciente").className = "mensaje form-full";

    if (limpiarBusqueda) {
        document.getElementById("buscarIdentificacion").value = "";
        document.getElementById("mensajeBusqueda").textContent = "";
        document.getElementById("mensajeBusqueda").className = "mensaje";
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