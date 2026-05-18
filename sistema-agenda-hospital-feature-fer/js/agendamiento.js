console.log("agendamiento.js flujo secuencial v81 cargado");

let estudiosDisponibles = [];
let estudiosSeleccionados = [];
let horariosPorArea = {};

let estudioPendiente = null;
let areaHorarioActiva = "";
let horariosAreaActuales = [];
let periodoHorarioActual = "todos";
let modoHorario = "nuevo";

let rolUsuarioActual = "";
let citaEditandoActual = null;

let citasDelDiaActuales = [];
let paginaCitasActual = 1;
let citasPorPagina = 8;
let paginadoAutomatico = true;
let indiceInicioAutomaticoCitas = 0;
let filtroCitasTexto = "";

const TIEMPO_MAXIMO_INACTIVIDAD_MS = 60 * 60 * 1000; // 1 hora
// Para prueba rápida usa temporalmente:
// const TIEMPO_MAXIMO_INACTIVIDAD_MS = 60 * 1000; // 1 minuto

const CLAVE_ULTIMA_ACTIVIDAD = "ris_ultima_actividad";
const TIEMPO_MINIMO_REGISTRO_ACTIVIDAD_MS = 5000;

let temporizadorInactividad = null;
let cerrandoPorInactividad = false;
let ultimoRegistroActividadMs = 0;

document.addEventListener("DOMContentLoaded", async function () {
    const sesionValida = await validarSesionAgendamiento();

    if (sesionValida) {
        inicializarControlInactividad();
        configurarFechaActual();
        configurarEventosIniciales();
        iniciarActualizacionAutomaticaPaginado();
        await cargarEstudiosActivos();
        await cargarCitasDelDia();
    }
});

async function validarSesionAgendamiento() {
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
            return false;
        }

        const rol = resultado.usuario.rol;
        rolUsuarioActual = rol;

        if (rol !== "Admin" && rol !== "Recepcion") {
            alert("No tiene permisos para acceder al módulo de agendamiento.");
            window.location.href = "dashboard.html";
            return false;
        }

        return true;

    } catch (error) {
        console.error("Error al validar sesión:", error);
        localStorage.removeItem(CLAVE_ULTIMA_ACTIVIDAD);
        window.location.href = "../index.html";
        return false;
    }
}

function inicializarControlInactividad() {
    const ahora = Date.now();
    const ultimaActividadGuardada = Number(localStorage.getItem(CLAVE_ULTIMA_ACTIVIDAD));

    if (
        !ultimaActividadGuardada ||
        isNaN(ultimaActividadGuardada) ||
        ahora - ultimaActividadGuardada >= TIEMPO_MAXIMO_INACTIVIDAD_MS
    ) {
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

    window.addEventListener("storage", function (e) {
        if (e.key === CLAVE_ULTIMA_ACTIVIDAD) {
            programarVerificacionInactividad();
        }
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

    if (ahora - ultimoRegistroActividadMs < TIEMPO_MINIMO_REGISTRO_ACTIVIDAD_MS) {
        return;
    }

    ultimoRegistroActividadMs = ahora;
    localStorage.setItem(CLAVE_ULTIMA_ACTIVIDAD, ahora.toString());
    programarVerificacionInactividad();
}

function programarVerificacionInactividad() {
    clearTimeout(temporizadorInactividad);

    const ahora = Date.now();
    let ultimaActividad = Number(localStorage.getItem(CLAVE_ULTIMA_ACTIVIDAD));

    if (!ultimaActividad || isNaN(ultimaActividad)) {
        ultimaActividad = ahora;
        localStorage.setItem(CLAVE_ULTIMA_ACTIVIDAD, ahora.toString());
    }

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

function configurarFechaActual() {
    const hoy = obtenerFechaHoyISO();

    const fechaCita = document.getElementById("fechaCita");
    const fechaConsultaCitas = document.getElementById("fechaConsultaCitas");

    if (fechaCita) {
        fechaCita.value = hoy;

        if (rolUsuarioActual === "Recepcion") {
            fechaCita.min = hoy;
        }
    }

    if (fechaConsultaCitas) {
        fechaConsultaCitas.value = hoy;
    }

    actualizarEstadoBotonAgendarPorFecha();
}

function configurarEventosIniciales() {
    document.getElementById("btnLogout").addEventListener("click", cerrarSesion);
    document.getElementById("btnBuscarPaciente").addEventListener("click", buscarPacientePorIdentificacion);

    document.getElementById("identificacionPaciente").addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
            e.preventDefault();
            buscarPacientePorIdentificacion();
        }
    });

    document.getElementById("nombrePacienteRapido").addEventListener("input", actualizarResumenPaciente);
    document.getElementById("telefonoPacienteInput").addEventListener("input", actualizarResumenPaciente);

    document.getElementById("fechaCita").addEventListener("change", function () {
        if (rolUsuarioActual === "Recepcion" && esFechaPasada(this.value)) {
            this.value = obtenerFechaHoyISO();
            mostrarMensajeAgendamiento("Recepción no puede agendar en fechas pasadas.", "error");
        }

        horariosPorArea = {};
        estudiosSeleccionados = [];
        limpiarPasoActual();
        renderizarTodo();
        actualizarEstadoBotonAgendarPorFecha();
    });

    const fechaConsultaCitas = document.getElementById("fechaConsultaCitas");

    if (fechaConsultaCitas) {
        fechaConsultaCitas.addEventListener("change", async function () {
            limpiarFiltroCitasFecha();
            paginadoAutomatico = true;
            paginaCitasActual = 1;
            indiceInicioAutomaticoCitas = 0;
            await cargarCitasDelDia();
        });
    }

    document.getElementById("btnAbrirModalEstudios").addEventListener("click", abrirModalEstudios);
    document.getElementById("btnCerrarModalEstudios").addEventListener("click", cerrarModalEstudios);
    document.getElementById("btnTerminarModalEstudios").addEventListener("click", guardarDesdeModalRapido);
    document.getElementById("btnLimpiarEstudiosModal").addEventListener("click", limpiarEstudiosModal);

    document.getElementById("btnAceptarSugerencia").addEventListener("click", aceptarSugerencia);

    document.getElementById("btnCambiarSugerencia").addEventListener("click", function () {
        if (!estudioPendiente) return;
        abrirSelectorHorario(estudioPendiente.area, "cambiar_bloque", true);
    });

    document.getElementById("btnUsarHoraRapida").addEventListener("click", usarHoraRapida);

    configurarBuscadorEstudiosModal();
    configurarFiltrosHorario();
    configurarModalEditarCita();

    document.getElementById("formAgendamientoRapido").addEventListener("submit", function (e) {
        e.preventDefault();
        guardarOCambiarCita();
    });

    document.getElementById("btnCancelarReprogramacion").addEventListener("click", cancelarModoReprogramacion);

    const btnRecargarAgenda = document.getElementById("btnRecargarAgenda");

if (btnRecargarAgenda) {
    btnRecargarAgenda.addEventListener("click", async function () {
        paginaCitasActual = 1;
        indiceInicioAutomaticoCitas = 0;

        if (filtroCitasTexto.trim() !== "") {
            paginadoAutomatico = false;
        } else {
            paginadoAutomatico = true;
        }

        await cargarCitasDelDia();
    });
}

const btnVolverCitasHoy = document.getElementById("btnVolverCitasHoy");

if (btnVolverCitasHoy) {
    btnVolverCitasHoy.addEventListener("click", async function () {
        await volverACitasActuales();
    });
}

const buscadorCitasFecha = document.getElementById("buscadorCitasFecha");

if (buscadorCitasFecha) {
    buscadorCitasFecha.addEventListener("input", function () {
        filtroCitasTexto = buscadorCitasFecha.value.trim();
        paginaCitasActual = 1;
        indiceInicioAutomaticoCitas = 0;

        if (filtroCitasTexto !== "") {
            paginadoAutomatico = false;
        } else {
            paginadoAutomatico = esFechaHoy(obtenerFechaConsultaCitas());
        }

        renderizarCitasPaginadas();
    });

    buscadorCitasFecha.addEventListener("keydown", function (e) {
        if (e.key === "Escape") {
            limpiarFiltroCitasFecha();
            paginaCitasActual = 1;
            paginadoAutomatico = esFechaHoy(obtenerFechaConsultaCitas());
            renderizarCitasPaginadas();
        }
    });
}

    document.getElementById("modalEstudiosRapido").addEventListener("click", function (e) {
        if (e.target.id === "modalEstudiosRapido") {
            cerrarModalEstudios();
        }
    });
}

function iniciarActualizacionAutomaticaPaginado() {
    setInterval(function () {
        const fechaSeleccionada = obtenerFechaConsultaCitas();

        if (!fechaSeleccionada) {
            return;
        }

        if (paginadoAutomatico && esFechaHoy(fechaSeleccionada)) {
            renderizarCitasPaginadas();
        }
    }, 60000);

    setInterval(async function () {
        const fechaSeleccionada = obtenerFechaConsultaCitas();

        if (!fechaSeleccionada) {
            return;
        }

        await cargarCitasDelDia();
    }, 300000);
}

function actualizarResumenPaciente() {
    const nombre = document.getElementById("nombrePacienteRapido").value.trim();
    const telefono = document.getElementById("telefonoPacienteInput").value.trim();

    document.getElementById("nombrePaciente").textContent = nombre || "No seleccionado";
    document.getElementById("telefonoPaciente").textContent = telefono || "No registrado";
}

async function buscarPacientePorIdentificacion() {
    const identificacion = document.getElementById("identificacionPaciente").value.trim();
    const mensajePaciente = document.getElementById("mensajePacienteCita");

    if (identificacion === "") {
        mensajePaciente.textContent = "La identificación es opcional. Puede agendar solo con el nombre.";
        mensajePaciente.className = "mensaje";
        return;
    }

    mensajePaciente.textContent = "Buscando paciente...";
    mensajePaciente.className = "mensaje";

    try {
        const respuesta = await fetch(`../api/pacientes_buscar.php?identificacion=${encodeURIComponent(identificacion)}`, {
            method: "GET",
            cache: "no-store"
        });

        const resultado = await respuesta.json();

        if (!resultado.success || !resultado.existe) {
            mensajePaciente.textContent = "Paciente no encontrado. Se podrá agendar como paciente temporal.";
            mensajePaciente.className = "mensaje";
            actualizarResumenPaciente();
            return;
        }

        const paciente = resultado.paciente;

        document.getElementById("nombrePacienteRapido").value =
            `${paciente.nombres || ""} ${paciente.apellidos || ""}`.trim();

        document.getElementById("telefonoPacienteInput").value = paciente.telefono || "";

        actualizarResumenPaciente();

        mensajePaciente.textContent = "Paciente cargado correctamente.";
        mensajePaciente.className = "mensaje correcto";

    } catch (error) {
        console.error("Error al buscar paciente:", error);
        mensajePaciente.textContent = "No se pudo consultar el paciente. Puede continuar con el nombre ingresado.";
        mensajePaciente.className = "mensaje";
    }
}

/* ==========================
   MODAL RÁPIDO
========================== */

function abrirModalEstudios() {
    const fecha = document.getElementById("fechaCita").value;

    if (rolUsuarioActual === "Recepcion" && esFechaPasada(fecha)) {
        mostrarMensajeAgendamiento("Recepción no puede agendar en fechas pasadas.", "error");
        return;
    }

    document.getElementById("modalEstudiosRapido").classList.remove("oculto");
    limpiarPasoActual();
    renderizarTodo();
    actualizarBotonGuardarModal();

    const observacionesPrincipal = document.getElementById("observacionesCita");
    const observacionesModal = document.getElementById("observacionesCitaModal");

    if (observacionesPrincipal && observacionesModal) {
        observacionesModal.value = observacionesPrincipal.value || "";
    }

    setTimeout(function () {
        document.getElementById("buscadorEstudioModal").focus();
    }, 100);
}

function cerrarModalEstudios() {
    document.getElementById("modalEstudiosRapido").classList.add("oculto");
    document.getElementById("comboListaEstudiosModal").style.display = "none";
    limpiarPasoActual();
    renderizarResumenPrincipal();
}

function limpiarPasoActual() {
    estudioPendiente = null;
    areaHorarioActiva = "";
    horariosAreaActuales = [];
    periodoHorarioActual = "todos";
    modoHorario = "nuevo";

    document.getElementById("panelEstudioActual").classList.add("oculto");
    document.getElementById("panelSugerencia").classList.add("oculto");
    document.getElementById("panelSeleccionHorario").classList.add("oculto");
    document.getElementById("listaHorariosArea").innerHTML =
        `<p class="texto-ayuda">Seleccione un estudio para cargar horarios.</p>`;
    document.getElementById("horaRapidaInput").value = "";
}

function configurarBuscadorEstudiosModal() {
    const buscador = document.getElementById("buscadorEstudioModal");
    const lista = document.getElementById("comboListaEstudiosModal");

    buscador.addEventListener("focus", function () {
        mostrarSugerenciasEstudiosModal(buscador.value);
    });

    buscador.addEventListener("click", function () {
        mostrarSugerenciasEstudiosModal(buscador.value);
    });

    buscador.addEventListener("input", function () {
        mostrarSugerenciasEstudiosModal(buscador.value);
    });

    document.addEventListener("click", function (e) {
        const combo = document.querySelector(".combo-estudio-modal");

        if (combo && !combo.contains(e.target)) {
            lista.style.display = "none";
        }
    });
}

async function cargarEstudiosActivos() {
    const buscador = document.getElementById("buscadorEstudioModal");

    estudiosDisponibles = [];

    try {
        const respuesta = await fetch("../api/estudios_listar.php?solo_activos=1", {
            method: "GET",
            cache: "no-store"
        });

        const resultado = await respuesta.json();

        if (!resultado.success) {
            buscador.placeholder = "No se pudieron cargar los estudios";
            return;
        }

        estudiosDisponibles = (resultado.estudios || []).filter(function (estudio) {
            return estudio && estudio.id && estudio.nombre && estudio.area;
        });

        buscador.placeholder = estudiosDisponibles.length > 0
            ? "Escriba estudio o área..."
            : "No existen estudios activos";

    } catch (error) {
        console.error("Error al cargar estudios:", error);
        buscador.placeholder = "Error al cargar estudios";
    }
}

function mostrarSugerenciasEstudiosModal(textoBusqueda) {
    const lista = document.getElementById("comboListaEstudiosModal");
    const filtro = normalizarTexto(textoBusqueda);

    lista.innerHTML = "";

    if (!estudiosDisponibles || estudiosDisponibles.length === 0) {
        lista.innerHTML = `<div class="combo-sin-resultados">No hay estudios activos cargados.</div>`;
        lista.style.display = "block";
        return;
    }

    let resultados = estudiosDisponibles;

    if (filtro !== "") {
        resultados = estudiosDisponibles.filter(function (estudio) {
            const nombre = normalizarTexto(estudio.nombre);
            const area = normalizarTexto(estudio.area);

            return nombre.includes(filtro) || area.includes(filtro);
        });
    }

    resultados = resultados.slice(0, 25);

    if (resultados.length === 0) {
        lista.innerHTML = `<div class="combo-sin-resultados">No se encontraron estudios.</div>`;
        lista.style.display = "block";
        return;
    }

    resultados.forEach(function (estudio) {
        const opcion = document.createElement("div");
        opcion.className = "combo-opcion-modal";

        opcion.innerHTML = `
            <strong>${escaparHTML(estudio.nombre)}</strong>
            <span>${escaparHTML(estudio.area)} · ${Number(estudio.duracion_base_min)} minutos</span>
        `;

        opcion.addEventListener("mousedown", function (e) {
            e.preventDefault();
            seleccionarEstudioRapido(estudio.id);
        });

        lista.appendChild(opcion);
    });

    lista.style.display = "block";
}

function seleccionarEstudioRapido(estudioId) {
    const estudio = estudiosDisponibles.find(item => Number(item.id) === Number(estudioId));

    if (!estudio) return;

    const yaExiste = estudiosSeleccionados.some(item => Number(item.id) === Number(estudio.id));

    if (yaExiste) {
        mostrarMensajeAgendamiento("Este estudio ya fue agregado.", "error");
        return;
    }

    estudioPendiente = {
        id: Number(estudio.id),
        nombre: estudio.nombre,
        area: estudio.area,
        duracion_base_min: Number(estudio.duracion_base_min || 0),
        bloques_base: Number(estudio.bloques_base || 0)
    };

    document.getElementById("buscadorEstudioModal").value = "";
    document.getElementById("comboListaEstudiosModal").style.display = "none";

    mostrarPanelEstudioPendiente();

    const areaYaExiste = estudiosSeleccionados.some(item => item.area === estudioPendiente.area);

    if (areaYaExiste) {
        mostrarSugerenciaMismaArea();
    } else {
        abrirSelectorHorario(estudioPendiente.area, "nuevo", true);
    }
}

function mostrarPanelEstudioPendiente() {
    document.getElementById("panelEstudioActual").classList.remove("oculto");
    document.getElementById("tituloEstudioActual").textContent = estudioPendiente.nombre;
    document.getElementById("detalleEstudioActual").textContent =
        `${estudioPendiente.area} · ${estudioPendiente.duracion_base_min} minutos`;
}

function mostrarSugerenciaMismaArea() {
    const area = estudioPendiente.area;
    const horaInicioArea = horariosPorArea[area]?.hora_inicio;

    if (!horaInicioArea) {
        abrirSelectorHorario(area, "nuevo", true);
        return;
    }

    const virtual = [...estudiosSeleccionados, estudioPendiente];
    const asignacion = obtenerAsignacionAreaVirtual(area, virtual, horaInicioArea);

    document.getElementById("panelSugerencia").classList.remove("oculto");
    document.getElementById("panelSeleccionHorario").classList.add("oculto");

    document.getElementById("textoSugerencia").innerHTML = `
        <strong>Sugerencia automática:</strong><br>
        El bloque de <strong>${escaparHTML(area)}</strong> quedaría de 
        <strong>${asignacion.hora_inicio} a ${asignacion.hora_fin}</strong>.<br>
        ${asignacion.estudios.map(est => `
            ${escaparHTML(est.nombre)}: ${est.hora_inicio} - ${est.hora_fin}
        `).join("<br>")}
    `;
}

async function aceptarSugerencia() {
    if (!estudioPendiente) return;

    const area = estudioPendiente.area;
    const horaInicioArea = horariosPorArea[area]?.hora_inicio;

    if (!horaInicioArea) {
        abrirSelectorHorario(area, "nuevo", true);
        return;
    }

    const virtual = [...estudiosSeleccionados, estudioPendiente];
    const duracionArea = calcularDuracionAreaVirtual(area, virtual);
    const asignacion = obtenerAsignacionAreaVirtual(area, virtual, horaInicioArea);

    const disponible = await validarHorarioArea(area, horaInicioArea, duracionArea);

    if (!disponible) {
        mostrarMensajeAgendamiento("La sugerencia ya no está disponible. Seleccione otro horario.", "error");
        abrirSelectorHorario(area, "cambiar_bloque", true);
        return;
    }

    if (existeCrucePacienteLocal(area, asignacion.hora_inicio, asignacion.hora_fin)) {
        mostrarMensajeAgendamiento("La sugerencia cruza con otro estudio del paciente.", "error");
        abrirSelectorHorario(area, "cambiar_bloque", true);
        return;
    }

    estudiosSeleccionados.push(estudioPendiente);
    estudioPendiente = null;

    limpiarPasoActual();
    renderizarTodo();
    enfocarBuscador();

    mostrarMensajeAgendamiento("Estudio agregado con horario sugerido.", "correcto");
}

async function abrirSelectorHorario(area, modo, incluirPendiente) {
    areaHorarioActiva = area;
    modoHorario = modo;

    document.getElementById("panelSugerencia").classList.add("oculto");
    document.getElementById("panelSeleccionHorario").classList.remove("oculto");

    periodoHorarioActual = "todos";
    document.querySelectorAll(".filtros-periodo button").forEach(btn => {
        btn.classList.toggle("activo", btn.dataset.periodo === "todos");
    });

    const fecha = document.getElementById("fechaCita").value;
    const duracionArea = incluirPendiente
        ? calcularDuracionAreaConPendiente(area)
        : calcularDuracionArea(area);

    if (!fecha) {
        mostrarMensajeAgendamiento("Seleccione una fecha antes de elegir horario.", "error");
        return;
    }

    if (rolUsuarioActual === "Recepcion" && esFechaPasada(fecha)) {
        document.getElementById("listaHorariosArea").innerHTML =
            `<p class="mensaje error">Recepción no puede agendar en fechas pasadas.</p>`;
        return;
    }

    document.getElementById("listaHorariosArea").innerHTML =
        `<p class="texto-ayuda">Cargando horarios de ${escaparHTML(area)}...</p>`;

    try {
        const citaReprogramarId = document.getElementById("citaReprogramarId").value;

        let url = `../api/horarios_disponibles.php?fecha=${encodeURIComponent(fecha)}&area=${encodeURIComponent(area)}&duracion_min=${encodeURIComponent(duracionArea)}`;

        if (citaReprogramarId !== "") {
            url += `&cita_id_excluir=${encodeURIComponent(citaReprogramarId)}`;
        }

        const respuesta = await fetch(url, {
            method: "GET",
            cache: "no-store"
        });

        const resultado = await respuesta.json();

        if (!resultado.success) {
            document.getElementById("listaHorariosArea").innerHTML =
                `<p class="mensaje error">${resultado.mensaje}</p>`;
            return;
        }

        horariosAreaActuales = resultado.horarios || [];
        renderizarHorariosArea();

    } catch (error) {
        console.error("Error al cargar horarios:", error);
        document.getElementById("listaHorariosArea").innerHTML =
            `<p class="mensaje error">Error al cargar horarios.</p>`;
    }
}

function renderizarHorariosArea() {
    const contenedor = document.getElementById("listaHorariosArea");

    if (!horariosAreaActuales || horariosAreaActuales.length === 0) {
        contenedor.innerHTML = `<p class="texto-ayuda">No existen horarios disponibles.</p>`;
        return;
    }

    let horarios = horariosAreaActuales;

    if (periodoHorarioActual !== "todos") {
        horarios = horarios.filter(horario => obtenerPeriodoHora(horario.hora_inicio) === periodoHorarioActual);
    }

    if (horarios.length === 0) {
        contenedor.innerHTML = `<p class="texto-ayuda">No hay horarios en este periodo.</p>`;
        return;
    }

    contenedor.innerHTML = `<div class="horarios-modal-grid"></div>`;
    const grid = contenedor.querySelector(".horarios-modal-grid");

    horarios.forEach(function (horario) {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.textContent = horario.hora_inicio;

        const cruzaPaciente = existeCrucePacienteLocal(
            areaHorarioActiva,
            horario.hora_inicio,
            horario.hora_fin
        );

        const esPasadoRecepcion = esHorarioPasadoParaRecepcion(horario.hora_inicio);

        if (!horario.disponible) {
            boton.className = "btn-horario-modal ocupado";
            boton.disabled = true;
            boton.title = "Área ocupada";
        } else if (esPasadoRecepcion) {
            boton.className = "btn-horario-modal pasado";
            boton.disabled = true;
            boton.title = "Recepción no puede agendar horarios pasados";
        } else if (cruzaPaciente) {
            boton.className = "btn-horario-modal paciente-ocupado";
            boton.disabled = true;
            boton.title = "El paciente ya tiene otro estudio en ese horario";
        } else {
            boton.className = "btn-horario-modal";
            boton.title = `Disponible de ${horario.hora_inicio} a ${horario.hora_fin}`;

            boton.addEventListener("click", function () {
                seleccionarHorarioParaPendiente(horario.hora_inicio);
            });
        }

        grid.appendChild(boton);
    });
}

async function usarHoraRapida() {
    const hora = document.getElementById("horaRapidaInput").value;

    if (!hora || !areaHorarioActiva) {
        mostrarMensajeAgendamiento("Ingrese una hora válida.", "error");
        return;
    }

    if (esHorarioPasadoParaRecepcion(hora)) {
        mostrarMensajeAgendamiento("Recepción no puede agendar horarios pasados.", "error");
        return;
    }

    const area = areaHorarioActiva;
    const duracion = estudioPendiente
        ? calcularDuracionAreaConPendiente(area)
        : calcularDuracionArea(area);

    const disponible = await validarHorarioArea(area, hora, duracion);

    if (!disponible) {
        mostrarMensajeAgendamiento("La hora ingresada no está disponible.", "error");
        return;
    }

    const horaFin = sumarMinutosHora(hora, duracion);

    if (existeCrucePacienteLocal(area, hora, horaFin)) {
        mostrarMensajeAgendamiento("La hora ingresada cruza con otro estudio del paciente.", "error");
        return;
    }

    seleccionarHorarioParaPendiente(hora);
}

function seleccionarHorarioParaPendiente(horaInicio) {
    const area = areaHorarioActiva;

    if (esHorarioPasadoParaRecepcion(horaInicio)) {
        mostrarMensajeAgendamiento("Recepción no puede agendar horarios pasados.", "error");
        return;
    }

    horariosPorArea[area] = {
        hora_inicio: horaInicio
    };

    if (estudioPendiente) {
        const yaExiste = estudiosSeleccionados.some(item => Number(item.id) === Number(estudioPendiente.id));

        if (!yaExiste) {
            estudiosSeleccionados.push(estudioPendiente);
        }

        estudioPendiente = null;
    }

    limpiarPasoActual();
    renderizarTodo();
    enfocarBuscador();

    mostrarMensajeAgendamiento(`Horario asignado para ${area}: ${horaInicio}`, "correcto");
}

async function validarHorarioArea(area, horaInicio, duracionMin) {
    const fecha = document.getElementById("fechaCita").value;
    const citaReprogramarId = document.getElementById("citaReprogramarId").value;

    let url = `../api/horarios_disponibles.php?fecha=${encodeURIComponent(fecha)}&area=${encodeURIComponent(area)}&duracion_min=${encodeURIComponent(duracionMin)}`;

    if (citaReprogramarId !== "") {
        url += `&cita_id_excluir=${encodeURIComponent(citaReprogramarId)}`;
    }

    const respuesta = await fetch(url, {
        method: "GET",
        cache: "no-store"
    });

    const resultado = await respuesta.json();

    if (!resultado.success) {
        return false;
    }

    const horario = (resultado.horarios || []).find(item => item.hora_inicio === horaInicio);

    return horario && horario.disponible;
}

function configurarFiltrosHorario() {
    document.querySelectorAll(".filtros-periodo button").forEach(function (btn) {
        btn.addEventListener("click", function () {
            document.querySelectorAll(".filtros-periodo button").forEach(b => b.classList.remove("activo"));
            btn.classList.add("activo");

            periodoHorarioActual = btn.dataset.periodo;
            renderizarHorariosArea();
        });
    });
}

function enfocarBuscador() {
    setTimeout(function () {
        document.getElementById("buscadorEstudioModal").focus();
    }, 100);
}

/* ==========================
   GUARDAR DESDE POPUP
========================== */

function actualizarBotonGuardarModal() {
    const btn = document.getElementById("btnTerminarModalEstudios");
    const citaReprogramarId = document.getElementById("citaReprogramarId").value;

    if (!btn) {
        return;
    }

    if (citaReprogramarId !== "") {
        btn.textContent = "Guardar reprogramación";
    } else {
        btn.textContent = "Registrar cita";
    }
}

function validarAntesDeGuardarDesdeModal() {
    const pacienteNombre = document.getElementById("nombrePacienteRapido").value.trim();
    const fecha = document.getElementById("fechaCita").value;
    const bloquesArea = construirBloquesAreaPayload();

    if (pacienteNombre === "") {
        mostrarMensajeAgendamiento("Debe ingresar el nombre del paciente antes de guardar.", "error");
        return false;
    }

    if (fecha === "") {
        mostrarMensajeAgendamiento("Debe seleccionar una fecha antes de guardar.", "error");
        return false;
    }

    if (rolUsuarioActual === "Recepcion" && esFechaPasada(fecha)) {
        mostrarMensajeAgendamiento("Recepción no puede agendar en fechas pasadas.", "error");
        return false;
    }

    if (estudiosSeleccionados.length === 0) {
        mostrarMensajeAgendamiento("Debe agregar al menos un estudio.", "error");
        return false;
    }

    if (bloquesArea.some(bloque => bloque.hora_inicio === "")) {
        mostrarMensajeAgendamiento("Debe seleccionar horario para cada área antes de guardar.", "error");
        return false;
    }

    if (!validarBloquesNoPasadosFrontend(bloquesArea)) {
        mostrarMensajeAgendamiento("Recepción no puede agendar horarios pasados.", "error");
        return false;
    }

    return true;
}

async function guardarDesdeModalRapido() {
    const observacionesPrincipal = document.getElementById("observacionesCita");
    const observacionesModal = document.getElementById("observacionesCitaModal");

    if (observacionesPrincipal && observacionesModal) {
        observacionesPrincipal.value = observacionesModal.value.trim();
    }

    if (!validarAntesDeGuardarDesdeModal()) {
        return;
    }

    const btn = document.getElementById("btnTerminarModalEstudios");

    btn.disabled = true;
    btn.textContent = "Guardando...";

    try {
        await guardarOCambiarCita();
    } finally {
        btn.disabled = false;
        actualizarBotonGuardarModal();
    }
}

/* ==========================
   RENDERIZADO GENERAL
========================== */

function renderizarTodo() {
    renderizarProgramacionModal();
    renderizarResumenPrincipal();
}

function renderizarProgramacionModal() {
    const contenedor = document.getElementById("programacionActualModal");
    const contador = document.getElementById("contadorEstudiosSeleccionados");

    contador.textContent = `${estudiosSeleccionados.length} estudio${estudiosSeleccionados.length === 1 ? "" : "s"}`;

    const grupos = agruparEstudiosPorArea();
    const areas = Object.keys(grupos);

    if (areas.length === 0) {
        contenedor.innerHTML = `<p class="texto-ayuda">Todavía no hay estudios programados.</p>`;
        return;
    }

    contenedor.innerHTML = "";

    areas.forEach(function (area) {
        const asignacion = obtenerAsignacionArea(area);
        const card = document.createElement("div");
        card.className = "programacion-area";

        if (asignacion) {
            card.innerHTML = `
                <h5>${escaparHTML(area)}</h5>
                <p><strong>Horario:</strong> <span class="estado-horario-listo">${asignacion.hora_inicio} - ${asignacion.hora_fin}</span></p>
                <ul>
                    ${asignacion.estudios.map(est => `
                        <li>
                            ${escaparHTML(est.nombre)}: ${est.hora_inicio} - ${est.hora_fin}
                            <button type="button" class="btn-mini btn-mini-danger" data-id="${est.id}">Quitar</button>
                        </li>
                    `).join("")}
                </ul>
                <button type="button" class="btn-mini" data-area="${escaparHTML(area)}">Cambiar horario del bloque</button>
            `;
        } else {
            card.innerHTML = `
                <h5>${escaparHTML(area)}</h5>
                <p><strong>Horario:</strong> <span class="estado-horario-pendiente">Pendiente</span></p>
            `;
        }

        card.querySelectorAll(".btn-mini-danger").forEach(btn => {
            btn.addEventListener("click", function () {
                quitarEstudio(Number(btn.dataset.id));
            });
        });

        const btnCambiar = card.querySelector(".btn-mini:not(.btn-mini-danger)");

        if (btnCambiar) {
            btnCambiar.addEventListener("click", function () {
                estudioPendiente = null;
                abrirSelectorHorario(area, "cambiar_bloque", false);
                document.getElementById("panelEstudioActual").classList.remove("oculto");
                document.getElementById("tituloEstudioActual").textContent = `Cambiar horario de ${area}`;
                document.getElementById("detalleEstudioActual").textContent = `Se moverá el bloque completo de ${area}.`;
            });
        }

        contenedor.appendChild(card);
    });
}

function renderizarResumenPrincipal() {
    const resumen = document.getElementById("resumenEstudiosHorarios");
    const grupos = agruparEstudiosPorArea();
    const areas = Object.keys(grupos);

    if (areas.length === 0) {
        resumen.innerHTML = `<p class="texto-ayuda">No se han agregado estudios.</p>`;
        return;
    }

    resumen.innerHTML = "";

    areas.forEach(function (area) {
        const asignacion = obtenerAsignacionArea(area);
        const div = document.createElement("div");
        div.className = "resumen-area-item";

        if (asignacion) {
            div.innerHTML = `
                <strong>${escaparHTML(area)}:</strong> ${asignacion.hora_inicio} - ${asignacion.hora_fin}
                <ul>
                    ${asignacion.estudios.map(est => `
                        <li>${escaparHTML(est.nombre)}: ${est.hora_inicio} - ${est.hora_fin}</li>
                    `).join("")}
                </ul>
            `;
        } else {
            div.innerHTML = `
                <strong>${escaparHTML(area)}:</strong> horario pendiente
                <ul>
                    ${grupos[area].map(est => `<li>${escaparHTML(est.nombre)}</li>`).join("")}
                </ul>
            `;
        }

        resumen.appendChild(div);
    });
}

function quitarEstudio(estudioId) {
    const estudio = estudiosSeleccionados.find(item => Number(item.id) === Number(estudioId));

    estudiosSeleccionados = estudiosSeleccionados.filter(item => Number(item.id) !== Number(estudioId));

    if (estudio) {
        const quedanEnArea = estudiosSeleccionados.some(item => item.area === estudio.area);

        if (!quedanEnArea) {
            delete horariosPorArea[estudio.area];
        }
    }

    limpiarPasoActual();
    renderizarTodo();
}

/* ==========================
   CÁLCULOS
========================== */

function agruparEstudiosPorArea() {
    const grupos = {};

    estudiosSeleccionados.forEach(function (estudio) {
        if (!grupos[estudio.area]) {
            grupos[estudio.area] = [];
        }

        grupos[estudio.area].push(estudio);
    });

    return grupos;
}

function calcularDuracionArea(area) {
    return estudiosSeleccionados
        .filter(estudio => estudio.area === area)
        .reduce((total, estudio) => total + Number(estudio.duracion_base_min || 0), 0);
}

function calcularDuracionAreaConPendiente(area) {
    let total = calcularDuracionArea(area);

    if (estudioPendiente && estudioPendiente.area === area) {
        total += Number(estudioPendiente.duracion_base_min || 0);
    }

    return total;
}

function calcularDuracionAreaVirtual(area, lista) {
    return lista
        .filter(estudio => estudio.area === area)
        .reduce((total, estudio) => total + Number(estudio.duracion_base_min || 0), 0);
}

function obtenerAsignacionArea(area) {
    if (!horariosPorArea[area]) return null;

    return obtenerAsignacionAreaVirtual(area, estudiosSeleccionados, horariosPorArea[area].hora_inicio);
}

function obtenerAsignacionAreaVirtual(area, lista, horaInicioArea) {
    const estudiosArea = lista.filter(estudio => estudio.area === area);

    let cursor = horaInicioArea;
    const detalle = [];

    estudiosArea.forEach(function (estudio) {
        const inicio = cursor;
        const fin = sumarMinutosHora(inicio, Number(estudio.duracion_base_min || 0));

        detalle.push({
            id: estudio.id,
            nombre: estudio.nombre,
            area: estudio.area,
            duracion_min: Number(estudio.duracion_base_min || 0),
            hora_inicio: inicio,
            hora_fin: fin
        });

        cursor = fin;
    });

    return {
        area: area,
        hora_inicio: horaInicioArea,
        hora_fin: cursor,
        estudios: detalle
    };
}

function existeCrucePacienteLocal(areaActual, horaInicio, horaFin) {
    const inicio = horaAMinutos(horaInicio);
    const fin = horaAMinutos(horaFin);

    for (const area in horariosPorArea) {
        if (area === areaActual) continue;

        const asignacion = obtenerAsignacionArea(area);
        if (!asignacion) continue;

        const inicioExistente = horaAMinutos(asignacion.hora_inicio);
        const finExistente = horaAMinutos(asignacion.hora_fin);

        if (inicio < finExistente && fin > inicioExistente) {
            return true;
        }
    }

    return false;
}

function construirBloquesAreaPayload() {
    const grupos = agruparEstudiosPorArea();
    const areas = Object.keys(grupos);

    return areas.map(function (area) {
        const asignacion = obtenerAsignacionArea(area);

        return {
            area: area,
            hora_inicio: asignacion ? asignacion.hora_inicio : "",
            estudios_ids: grupos[area].map(estudio => Number(estudio.id))
        };
    });
}

/* ==========================
   GUARDAR / LISTAR
========================== */

async function guardarOCambiarCita() {
    const citaReprogramarId = document.getElementById("citaReprogramarId").value;

    if (citaReprogramarId !== "") {
        await reprogramarCita();
    } else {
        await registrarCita();
    }
}

async function registrarCita() {
    const mensaje = document.getElementById("mensajeAgendamiento");

    const pacienteNombre = document.getElementById("nombrePacienteRapido").value.trim();
    const identificacion = document.getElementById("identificacionPaciente").value.trim();
    const telefono = document.getElementById("telefonoPacienteInput").value.trim();
    const fecha = document.getElementById("fechaCita").value;
    const observaciones = document.getElementById("observacionesCita").value.trim();
    const bloquesArea = construirBloquesAreaPayload();

    if (pacienteNombre === "") {
        mensaje.textContent = "Debe ingresar el nombre del paciente.";
        mensaje.className = "mensaje error";
        return;
    }

    if (rolUsuarioActual === "Recepcion" && esFechaPasada(fecha)) {
        mensaje.textContent = "Recepción no puede agendar en fechas pasadas.";
        mensaje.className = "mensaje error";
        return;
    }

    if (estudiosSeleccionados.length === 0) {
        mensaje.textContent = "Debe agregar al menos un estudio.";
        mensaje.className = "mensaje error";
        return;
    }

    if (bloquesArea.some(bloque => bloque.hora_inicio === "")) {
        mensaje.textContent = "Debe seleccionar horario para cada área.";
        mensaje.className = "mensaje error";
        return;
    }

    if (!validarBloquesNoPasadosFrontend(bloquesArea)) {
        mensaje.textContent = "Recepción no puede agendar horarios pasados.";
        mensaje.className = "mensaje error";
        return;
    }

    const datos = {
        paciente_nombre: pacienteNombre,
        identificacion: identificacion,
        telefono: telefono,
        fecha: fecha,
        observaciones: observaciones,
        bloques_area: bloquesArea
    };

    mensaje.textContent = "Registrando cita...";
    mensaje.className = "mensaje";

    try {
        const respuesta = await fetch("../api/citas_crear.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(datos)
        });

        const resultado = await respuesta.json();

        if (resultado.success) {
            mensaje.textContent = resultado.mensaje;
            mensaje.className = "mensaje correcto";

            const fechaCreada = fecha;
            sincronizarFechaConsulta(fechaCreada);

            limpiarFormularioRapido();

            paginadoAutomatico = true;
            await cargarCitasDelDia();

            const modalRapido = document.getElementById("modalEstudiosRapido");

            if (modalRapido && !modalRapido.classList.contains("oculto")) {
                cerrarModalEstudios();
            }

        } else {
            mensaje.textContent = resultado.mensaje;
            mensaje.className = "mensaje error";
        }

    } catch (error) {
        console.error("Error al registrar cita:", error);
        mensaje.textContent = "Error de conexión al registrar la cita.";
        mensaje.className = "mensaje error";
    }
}

async function cargarCitasDelDia() {
    const tablaCitas = document.getElementById("tablaCitas");
    const fecha = obtenerFechaConsultaCitas();

    if (!fecha) {
        citasDelDiaActuales = [];
        tablaCitas.innerHTML = `<tr><td colspan="10">Seleccione una fecha para consultar citas.</td></tr>`;
        renderizarControlesPaginacionCitas([]);
        return;
    }

    tablaCitas.innerHTML = `<tr><td colspan="10">Cargando citas...</td></tr>`;

    try {
        const respuesta = await fetch(`../api/citas_listar_fecha.php?fecha=${encodeURIComponent(fecha)}`, {
            method: "GET",
            cache: "no-store"
        });

        const resultado = await respuesta.json();

        if (!resultado.success) {
            citasDelDiaActuales = [];
            tablaCitas.innerHTML = `<tr><td colspan="10">${resultado.mensaje}</td></tr>`;
            renderizarControlesPaginacionCitas([]);
            return;
        }

        citasDelDiaActuales = resultado.citas || [];

        if (filtroCitasTexto.trim() !== "") {
            paginadoAutomatico = false;
        }

        renderizarCitasPaginadas();

    } catch (error) {
        console.error("Error al cargar citas:", error);
        citasDelDiaActuales = [];
        tablaCitas.innerHTML = `<tr><td colspan="10">Error de conexión al cargar citas.</td></tr>`;
        renderizarControlesPaginacionCitas([]);
    }
}

function obtenerCitasFiltradas() {
    const filtro = normalizarTexto(filtroCitasTexto);

    if (filtro === "") {
        return citasDelDiaActuales;
    }

    return citasDelDiaActuales.filter(function (cita) {
        const nombreCompleto = `${cita.nombres || ""} ${cita.apellidos || ""}`;
        const textoBusqueda = [
            cita.identificacion || "",
            cita.paciente_id || "",
            cita.nombres || "",
            cita.apellidos || "",
            nombreCompleto,
            cita.telefono || "",
            cita.telefono_paciente || "",
            cita.telefono_contacto || "",
            cita.telefono_uso_whatsapp || "",
            cita.estudio || "",
            cita.area || ""
        ].join(" ");

        return normalizarTexto(textoBusqueda).includes(filtro);
    });
}

function limpiarFiltroCitasFecha() {
    filtroCitasTexto = "";

    const buscador = document.getElementById("buscadorCitasFecha");

    if (buscador) {
        buscador.value = "";
    }
}

async function volverACitasActuales() {
    const fechaHoy = obtenerFechaHoyISO();
    const fechaConsultaCitas = document.getElementById("fechaConsultaCitas");

    if (fechaConsultaCitas) {
        fechaConsultaCitas.value = fechaHoy;
    }

    limpiarFiltroCitasFecha();

    paginadoAutomatico = true;
    paginaCitasActual = 1;
    indiceInicioAutomaticoCitas = 0;

    await cargarCitasDelDia();
}

function renderizarCitasPaginadas() {
    const tablaCitas = document.getElementById("tablaCitas");
    const citasFiltradas = obtenerCitasFiltradas();
    const totalCitas = citasFiltradas.length;
    const totalGeneral = citasDelDiaActuales.length;
    const fecha = obtenerFechaConsultaCitas();
    const hayFiltro = filtroCitasTexto.trim() !== "";

    if (totalGeneral === 0) {
        tablaCitas.innerHTML = `<tr><td colspan="10">No existen citas registradas para esta fecha.</td></tr>`;
        renderizarControlesPaginacionCitas(citasFiltradas);
        return;
    }

    if (hayFiltro && totalCitas === 0) {
        tablaCitas.innerHTML = `
            <tr>
                <td colspan="10">
                    No se encontraron citas en esta fecha con el criterio:
                    <strong>${escaparHTML(filtroCitasTexto)}</strong>.
                </td>
            </tr>
        `;
        renderizarControlesPaginacionCitas(citasFiltradas);
        return;
    }

    if (!hayFiltro && paginadoAutomatico && esFechaHoy(fecha)) {
        indiceInicioAutomaticoCitas = calcularIndiceInicioSegunHoraActual(citasFiltradas);

        const inicio = indiceInicioAutomaticoCitas;
        const fin = inicio + citasPorPagina;
        const citasPagina = citasFiltradas.slice(inicio, fin);

        if (citasPagina.length === 0) {
            tablaCitas.innerHTML = `
                <tr>
                    <td colspan="10">
                        No hay citas próximas desde la hora actual. Puede usar “Anterior” para revisar citas anteriores.
                    </td>
                </tr>
            `;
        } else {
            mostrarCitasDelDia(citasPagina);
        }

        renderizarControlesPaginacionCitas(citasFiltradas);
        return;
    }

    const totalPaginas = Math.max(1, Math.ceil(totalCitas / citasPorPagina));

    if (paginaCitasActual < 1) {
        paginaCitasActual = 1;
    }

    if (paginaCitasActual > totalPaginas) {
        paginaCitasActual = totalPaginas;
    }

    const inicio = (paginaCitasActual - 1) * citasPorPagina;
    const fin = inicio + citasPorPagina;
    const citasPagina = citasFiltradas.slice(inicio, fin);

    mostrarCitasDelDia(citasPagina);
    renderizarControlesPaginacionCitas(citasFiltradas);
}

function construirTextoEstudiosConHorarios(cita) {
    if (Array.isArray(cita.estudios_detalle) && cita.estudios_detalle.length > 0) {
        return cita.estudios_detalle.map(function (detalle) {
            const nombre = detalle.nombre || "Estudio";
            const horaInicio = formatearHora(detalle.hora_inicio);
            const horaFin = formatearHora(detalle.hora_fin);

            if (horaInicio && horaFin) {
                return `
                    <div class="estudio-horario-tabla">
                        <strong>${escaparHTML(nombre)}</strong>
                        <span>(${escaparHTML(horaInicio)} - ${escaparHTML(horaFin)})</span>
                    </div>
                `;
            }

            if (horaInicio) {
                return `
                    <div class="estudio-horario-tabla">
                        <strong>${escaparHTML(nombre)}</strong>
                        <span>(${escaparHTML(horaInicio)})</span>
                    </div>
                `;
            }

            return `
                <div class="estudio-horario-tabla">
                    <strong>${escaparHTML(nombre)}</strong>
                </div>
            `;
        }).join("");
    }

    return escaparHTML(cita.estudio || "Sin estudio");
}

function mostrarCitasDelDia(citas) {
    const tablaCitas = document.getElementById("tablaCitas");

    if (!citas || citas.length === 0) {
        tablaCitas.innerHTML = `<tr><td colspan="10">No existen citas registradas para esta página.</td></tr>`;
        return;
    }

    tablaCitas.innerHTML = "";

    citas.forEach(function (cita) {
        const fila = document.createElement("tr");
        const estaCancelada = cita.estado === "Cancelado";

        if (estaCancelada) {
            fila.classList.add("fila-cancelada");
        }

        const nombreCompleto = `${cita.nombres} ${cita.apellidos}`.trim();
        const telefono = cita.telefono_uso_whatsapp || cita.telefono || "";
        const claseEstado = estaCancelada ? "estado-cancelado" : "estado-agendado";
        const claseSemaforo = obtenerClaseSemaforo(cita);

        fila.innerHTML = `
            <td>${formatearHora(cita.hora_inicio)} - ${formatearHora(cita.hora_fin)}</td>
            <td>${escaparHTML(nombreCompleto)}</td>
            <td>${escaparHTML(telefono || "No registrado")}</td>
            <td>${construirTextoEstudiosConHorarios(cita)}</td>
            <td>${escaparHTML(cita.area)}</td>
            <td class="celda-observaciones">${escaparHTML(cita.observaciones || "Sin observaciones")}</td>
            <td><span class="${claseEstado}">${escaparHTML(cita.estado)}</span></td>
            <td><span class="semaforo ${claseSemaforo}"></span></td>
            <td>${crearBotonWhatsApp(cita)}</td>
            <td></td>
        `;

        const tdAcciones = fila.querySelector("td:last-child");
        const puedeModificar = puedeModificarCita(cita);

        if (puedeModificar) {
            const btnEditar = document.createElement("button");
            btnEditar.type = "button";
            btnEditar.className = "btn-tabla";
            btnEditar.textContent = "Editar";
            btnEditar.addEventListener("click", function () {
                abrirModalEditarCita(cita);
            });

            const btnReprogramar = document.createElement("button");
            btnReprogramar.type = "button";
            btnReprogramar.className = "btn-tabla";
            btnReprogramar.textContent = "Reprogramar";
            btnReprogramar.addEventListener("click", function () {
                activarModoReprogramacion(cita);
            });

            const btnCancelar = document.createElement("button");
            btnCancelar.type = "button";
            btnCancelar.className = "btn-tabla btn-tabla-danger";
            btnCancelar.textContent = "Cancelar";
            btnCancelar.addEventListener("click", function () {
                cancelarCita(cita);
            });

            tdAcciones.appendChild(btnEditar);
            tdAcciones.appendChild(btnReprogramar);
            tdAcciones.appendChild(btnCancelar);

        } else {
            if (estaCancelada) {
                tdAcciones.innerHTML = `<span class="solo-consulta">Sin acciones</span>`;
            } else {
                tdAcciones.innerHTML = `<span class="solo-consulta">Solo consulta</span>`;
            }
        }

        tablaCitas.appendChild(fila);
    });
}

function calcularIndiceInicioSegunHoraActual(citas) {
    if (!citas || citas.length === 0) {
        return 0;
    }

    const fecha = obtenerFechaConsultaCitas();

    if (!esFechaHoy(fecha)) {
        return 0;
    }

    const minutosActuales = obtenerMinutosActuales();

    const indice = citas.findIndex(function (cita) {
        return horaAMinutos(cita.hora_inicio) >= minutosActuales;
    });

    if (indice === -1) {
        return citas.length;
    }

    return indice;
}

function renderizarControlesPaginacionCitas(citasBase = null) {
    const contenedor = document.getElementById("controlesPaginacionCitas");

    if (!contenedor) {
        return;
    }

    const citasParaPaginar = Array.isArray(citasBase) ? citasBase : obtenerCitasFiltradas();
    const totalCitas = citasParaPaginar.length;
    const totalGeneral = citasDelDiaActuales.length;
    const fecha = obtenerFechaConsultaCitas();
    const hayFiltro = filtroCitasTexto.trim() !== "";

    if (totalGeneral === 0) {
        contenedor.innerHTML = "";
        return;
    }

    if (totalCitas === 0 && hayFiltro) {
        contenedor.innerHTML = `
            <div class="paginacion-info">
                0 coincidencias de ${totalGeneral} citas en la fecha seleccionada.
                <span class="modo-manual">Búsqueda activa</span>
            </div>

            <div class="paginacion-acciones">
                <button type="button" id="btnLimpiarBusquedaCitas">
                    Limpiar búsqueda
                </button>

                <button type="button" id="btnVerCitasActuales">
                    Ver citas actuales
                </button>
            </div>
        `;

        document.getElementById("btnLimpiarBusquedaCitas").addEventListener("click", function () {
            limpiarFiltroCitasFecha();
            paginaCitasActual = 1;
            paginadoAutomatico = esFechaHoy(obtenerFechaConsultaCitas());
            renderizarCitasPaginadas();
        });

        document.getElementById("btnVerCitasActuales").addEventListener("click", async function () {
            await volverACitasActuales();
        });

        return;
    }

    const totalPaginas = Math.max(1, Math.ceil(totalCitas / citasPorPagina));

    if (!hayFiltro && paginadoAutomatico && esFechaHoy(fecha)) {
        const inicioIndice = indiceInicioAutomaticoCitas;
        const finIndice = Math.min(inicioIndice + citasPorPagina, totalCitas);

        const textoRango = inicioIndice >= totalCitas
            ? `No hay citas próximas de ${totalCitas} registradas`
            : `Mostrando ${inicioIndice + 1}-${finIndice} de ${totalCitas} citas`;

        contenedor.innerHTML = `
            <div class="paginacion-info">
                ${textoRango}
                <span class="modo-auto">Modo automático según hora actual</span>
            </div>

            <div class="paginacion-acciones">
                <button type="button" id="btnPaginaAnterior" ${inicioIndice <= 0 ? "disabled" : ""}>
                    Anterior
                </button>

                <span>Vista actual</span>

                <button type="button" id="btnPaginaSiguiente" ${finIndice >= totalCitas ? "disabled" : ""}>
                    Siguiente
                </button>

                <button type="button" id="btnVerCitasActuales" disabled>
                    Ver citas actuales
                </button>
            </div>
        `;

        document.getElementById("btnPaginaAnterior").addEventListener("click", function () {
            paginadoAutomatico = false;

            if (inicioIndice >= totalCitas) {
                paginaCitasActual = totalPaginas;
            } else {
                paginaCitasActual = Math.max(1, Math.ceil(inicioIndice / citasPorPagina));
            }

            renderizarCitasPaginadas();
        });

        document.getElementById("btnPaginaSiguiente").addEventListener("click", function () {
            paginadoAutomatico = false;
            paginaCitasActual = Math.floor(finIndice / citasPorPagina) + 1;

            if (paginaCitasActual > totalPaginas) {
                paginaCitasActual = totalPaginas;
            }

            renderizarCitasPaginadas();
        });

        return;
    }

    const inicio = (paginaCitasActual - 1) * citasPorPagina + 1;
    const fin = Math.min(paginaCitasActual * citasPorPagina, totalCitas);

    const textoBusqueda = hayFiltro
        ? `Mostrando ${inicio}-${fin} de ${totalCitas} coincidencias. Total de citas en la fecha: ${totalGeneral}.`
        : `Mostrando ${inicio}-${fin} de ${totalCitas} citas`;

    contenedor.innerHTML = `
        <div class="paginacion-info">
            ${textoBusqueda}
            <span class="modo-manual">${hayFiltro ? "Búsqueda activa" : "Navegación manual"}</span>
        </div>

        <div class="paginacion-acciones">
            <button type="button" id="btnPaginaAnterior" ${paginaCitasActual <= 1 ? "disabled" : ""}>
                Anterior
            </button>

            <span>Página ${paginaCitasActual} de ${totalPaginas}</span>

            <button type="button" id="btnPaginaSiguiente" ${paginaCitasActual >= totalPaginas ? "disabled" : ""}>
                Siguiente
            </button>

            ${hayFiltro ? `
                <button type="button" id="btnLimpiarBusquedaCitas">
                    Limpiar búsqueda
                </button>
            ` : ""}

            <button type="button" id="btnVerCitasActuales">
                Ver citas actuales
            </button>
        </div>
    `;

    document.getElementById("btnPaginaAnterior").addEventListener("click", function () {
        if (paginaCitasActual > 1) {
            paginaCitasActual--;
            paginadoAutomatico = false;
            renderizarCitasPaginadas();
        }
    });

    document.getElementById("btnPaginaSiguiente").addEventListener("click", function () {
        if (paginaCitasActual < totalPaginas) {
            paginaCitasActual++;
            paginadoAutomatico = false;
            renderizarCitasPaginadas();
        }
    });

    const btnLimpiarBusqueda = document.getElementById("btnLimpiarBusquedaCitas");

    if (btnLimpiarBusqueda) {
        btnLimpiarBusqueda.addEventListener("click", function () {
            limpiarFiltroCitasFecha();
            paginaCitasActual = 1;
            paginadoAutomatico = esFechaHoy(obtenerFechaConsultaCitas());
            renderizarCitasPaginadas();
        });
    }

    document.getElementById("btnVerCitasActuales").addEventListener("click", async function () {
        await volverACitasActuales();
    });
}

/* ==========================
   EDITAR CITA
========================== */

function configurarModalEditarCita() {
    const btnCerrar = document.getElementById("btnCerrarModalEditar");
    const btnCancelar = document.getElementById("btnCancelarEditarCita");
    const btnGuardar = document.getElementById("btnGuardarEditarCita");
    const modal = document.getElementById("modalEditarCita");

    if (btnCerrar) {
        btnCerrar.addEventListener("click", cerrarModalEditarCita);
    }

    if (btnCancelar) {
        btnCancelar.addEventListener("click", cerrarModalEditarCita);
    }

    if (btnGuardar) {
        btnGuardar.addEventListener("click", guardarEdicionCita);
    }

    if (modal) {
        modal.addEventListener("click", function (e) {
            if (e.target.id === "modalEditarCita") {
                cerrarModalEditarCita();
            }
        });
    }
}

function abrirModalEditarCita(cita) {
    if (!puedeModificarCita(cita)) {
        mostrarMensajeAgendamiento(
            "Recepción solo puede consultar citas pasadas o ya iniciadas. No puede editarlas.",
            "error"
        );
        return;
    }

    citaEditandoActual = cita;

    const modal = document.getElementById("modalEditarCita");
    const inputId = document.getElementById("editarCitaId");
    const inputNombre = document.getElementById("editarNombrePaciente");
    const inputTelefono = document.getElementById("editarTelefonoPaciente");
    const inputObservaciones = document.getElementById("editarObservacionesCita");

    const ayudaNombre = document.getElementById("ayudaEditarNombre");
    const ayudaTelefono = document.getElementById("ayudaEditarTelefono");
    const textoOrigen = document.getElementById("textoOrigenPaciente");
    const mensaje = document.getElementById("mensajeEditarCita");

    const origen = obtenerOrigenPacienteCita(cita);
    const nombreCompleto = `${cita.nombres || ""} ${cita.apellidos || ""}`.trim();

    inputId.value = cita.id;
    inputNombre.value = nombreCompleto;
    inputTelefono.value = cita.telefono_paciente || cita.telefono || "";
    inputObservaciones.value = cita.observaciones || "";

    mensaje.textContent = "";
    mensaje.className = "mensaje";

    inputNombre.readOnly = true;
    inputTelefono.readOnly = true;

    ayudaNombre.textContent = "";
    ayudaTelefono.textContent = "";
    ayudaNombre.className = "texto-ayuda";
    ayudaTelefono.className = "texto-ayuda";

    if (origen === "TEMPORAL") {
        textoOrigen.textContent = "Paciente temporal / externo: Recepción puede corregir nombre y teléfono.";

        inputNombre.readOnly = false;
        inputTelefono.readOnly = false;

        ayudaNombre.textContent = "Editable porque el paciente fue ingresado sin registro oficial.";
        ayudaNombre.className = "texto-permitido";

        ayudaTelefono.textContent = "Editable porque el paciente fue ingresado sin registro oficial.";
        ayudaTelefono.className = "texto-permitido";

    } else if (origen === "ORACLE") {
        textoOrigen.textContent = "Paciente proveniente de base externa: datos personales de solo lectura.";

        inputNombre.readOnly = true;

        const telefonoOficial = cita.telefono_paciente || cita.telefono || "";

        if (telefonoOficial.trim() === "") {
            inputTelefono.readOnly = false;
            inputTelefono.value = cita.telefono_contacto || "";

            ayudaTelefono.textContent = "Solo se guardará como teléfono de contacto para esta cita. No modifica la base externa.";
            ayudaTelefono.className = "texto-permitido";
        } else {
            inputTelefono.readOnly = true;

            ayudaTelefono.textContent = "Teléfono proveniente de base externa. No se puede modificar.";
            ayudaTelefono.className = "texto-bloqueado";
        }

        ayudaNombre.textContent = "Nombre proveniente de base externa. No se puede modificar.";
        ayudaNombre.className = "texto-bloqueado";

    } else {
        textoOrigen.textContent = "Paciente local con identificación registrada: datos personales restringidos.";

        if (rolUsuarioActual === "Admin") {
            inputNombre.readOnly = false;
            inputTelefono.readOnly = false;

            ayudaNombre.textContent = "Editable solo para administrador.";
            ayudaNombre.className = "texto-permitido";

            ayudaTelefono.textContent = "Editable solo para administrador.";
            ayudaTelefono.className = "texto-permitido";
        } else {
            inputNombre.readOnly = true;
            inputTelefono.readOnly = true;

            ayudaNombre.textContent = "Recepción no puede modificar pacientes registrados con identificación.";
            ayudaNombre.className = "texto-bloqueado";

            ayudaTelefono.textContent = "Recepción no puede modificar pacientes registrados con identificación.";
            ayudaTelefono.className = "texto-bloqueado";
        }
    }

    modal.classList.remove("oculto");
}

function cerrarModalEditarCita() {
    citaEditandoActual = null;

    const modal = document.getElementById("modalEditarCita");

    if (modal) {
        modal.classList.add("oculto");
    }
}

async function guardarEdicionCita() {
    const mensaje = document.getElementById("mensajeEditarCita");

    if (!citaEditandoActual) {
        mensaje.textContent = "No hay una cita seleccionada.";
        mensaje.className = "mensaje error";
        return;
    }

    if (!puedeModificarCita(citaEditandoActual)) {
        mensaje.textContent = "Recepción solo puede consultar citas pasadas o ya iniciadas. No puede editarlas.";
        mensaje.className = "mensaje error";
        return;
    }

    const datos = {
        id: document.getElementById("editarCitaId").value,
        nombre_paciente: document.getElementById("editarNombrePaciente").value.trim(),
        telefono: document.getElementById("editarTelefonoPaciente").value.trim(),
        observaciones: document.getElementById("editarObservacionesCita").value.trim()
    };

    mensaje.textContent = "Guardando cambios...";
    mensaje.className = "mensaje";

    try {
        const respuesta = await fetch("../api/citas_actualizar_datos.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(datos)
        });

        const resultado = await respuesta.json();

        if (resultado.success) {
            mensaje.textContent = resultado.mensaje;
            mensaje.className = "mensaje correcto";

            await cargarCitasDelDia();

            setTimeout(function () {
                cerrarModalEditarCita();
            }, 500);

        } else {
            mensaje.textContent = resultado.mensaje;
            mensaje.className = "mensaje error";
        }

    } catch (error) {
        console.error("Error al actualizar cita:", error);
        mensaje.textContent = "Error de conexión al actualizar la cita.";
        mensaje.className = "mensaje error";
    }
}

/* ==========================
   REPROGRAMAR / CANCELAR
========================== */

function activarModoReprogramacion(cita) {
    if (!puedeModificarCita(cita)) {
        mostrarMensajeAgendamiento(
            "Recepción solo puede consultar citas pasadas o ya iniciadas. No puede reprogramarlas.",
            "error"
        );
        return;
    }

    document.getElementById("citaReprogramarId").value = cita.id;
    document.getElementById("btnRegistrarCita").textContent = "Guardar reprogramación";
    document.getElementById("btnCancelarReprogramacion").style.display = "inline-block";

    document.getElementById("identificacionPaciente").value = cita.identificacion || "";
    document.getElementById("nombrePacienteRapido").value = `${cita.nombres || ""} ${cita.apellidos || ""}`.trim();
    document.getElementById("telefonoPacienteInput").value = cita.telefono_paciente || cita.telefono || "";
    document.getElementById("fechaCita").value = cita.fecha;
    document.getElementById("observacionesCita").value = cita.observaciones || "";

    actualizarResumenPaciente();
    actualizarEstadoBotonAgendarPorFecha();

    estudiosSeleccionados = [];
    horariosPorArea = {};

    if (Array.isArray(cita.estudios_detalle)) {
        cita.estudios_detalle.forEach(function (detalle) {
            estudiosSeleccionados.push({
                id: Number(detalle.id),
                nombre: detalle.nombre,
                area: detalle.area,
                duracion_base_min: Number(detalle.duracion_min || 0),
                bloques_base: Number(detalle.bloques_base || 0)
            });

            if (!horariosPorArea[detalle.area]) {
                horariosPorArea[detalle.area] = {
                    hora_inicio: formatearHora(detalle.hora_inicio)
                };
            }
        });
    }

    renderizarTodo();

    mostrarMensajeAgendamiento("Cita cargada para reprogramación. Puede editar estudios y horarios.", "correcto");

    abrirModalEstudios();
}

async function reprogramarCita() {
    const mensaje = document.getElementById("mensajeAgendamiento");
    const citaId = document.getElementById("citaReprogramarId").value;
    const bloquesArea = construirBloquesAreaPayload();

    if (citaId === "") {
        mensaje.textContent = "No hay una cita seleccionada para reprogramar.";
        mensaje.className = "mensaje error";
        return;
    }

    if (rolUsuarioActual === "Recepcion" && esFechaPasada(document.getElementById("fechaCita").value)) {
        mensaje.textContent = "Recepción no puede reprogramar a fechas pasadas.";
        mensaje.className = "mensaje error";
        return;
    }

    if (bloquesArea.some(bloque => bloque.hora_inicio === "")) {
        mensaje.textContent = "Debe seleccionar horario para cada área.";
        mensaje.className = "mensaje error";
        return;
    }

    if (!validarBloquesNoPasadosFrontend(bloquesArea)) {
        mensaje.textContent = "Recepción no puede reprogramar a horarios pasados.";
        mensaje.className = "mensaje error";
        return;
    }

    const observacionesPrincipal = document.getElementById("observacionesCita");
    const observacionesModal = document.getElementById("observacionesCitaModal");

    if (
        observacionesPrincipal &&
        observacionesModal &&
        !document.getElementById("modalEstudiosRapido").classList.contains("oculto")
    ) {
        observacionesPrincipal.value = observacionesModal.value.trim();
    }

    const fechaReprogramada = document.getElementById("fechaCita").value;

    const datos = {
        id: citaId,
        fecha: fechaReprogramada,
        observaciones: document.getElementById("observacionesCita").value.trim(),
        bloques_area: bloquesArea
    };

    mensaje.textContent = "Reprogramando cita...";
    mensaje.className = "mensaje";

    try {
        const respuesta = await fetch("../api/citas_reprogramar.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(datos)
        });

        const resultado = await respuesta.json();

        if (resultado.success) {
            mensaje.textContent = resultado.mensaje;
            mensaje.className = "mensaje correcto";

            sincronizarFechaConsulta(fechaReprogramada);
            cancelarModoReprogramacion(false);

            paginadoAutomatico = true;
            await cargarCitasDelDia();

            const modalRapido = document.getElementById("modalEstudiosRapido");

            if (modalRapido && !modalRapido.classList.contains("oculto")) {
                cerrarModalEstudios();
            }

        } else {
            mensaje.textContent = resultado.mensaje;
            mensaje.className = "mensaje error";
        }

    } catch (error) {
        console.error("Error al reprogramar cita:", error);
        mensaje.textContent = "Error de conexión al reprogramar la cita.";
        mensaje.className = "mensaje error";
    }
}

function cancelarModoReprogramacion(limpiarMensaje = true) {
    document.getElementById("citaReprogramarId").value = "";
    document.getElementById("btnRegistrarCita").textContent = "Registrar cita";
    document.getElementById("btnCancelarReprogramacion").style.display = "none";

    limpiarFormularioRapido();

    if (limpiarMensaje) {
        mostrarMensajeAgendamiento("Reprogramación cancelada.", "");
    }
}

async function cancelarCita(cita) {
    const id = typeof cita === "object" ? cita.id : cita;

    if (typeof cita === "object" && !puedeModificarCita(cita)) {
        mostrarMensajeAgendamiento(
            "Recepción solo puede consultar citas pasadas o ya iniciadas. No puede cancelarlas.",
            "error"
        );
        return;
    }

    const confirmar = confirm(
        "¿Está seguro de cancelar esta cita?\n\n" +
        "La cita quedará registrada como cancelada y el horario volverá a estar disponible."
    );

    if (!confirmar) return;

    mostrarMensajeAgendamiento("Cancelando cita...", "");

    try {
        const respuesta = await fetch("../api/citas_cancelar.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ id: id })
        });

        const resultado = await respuesta.json();

        if (resultado.success) {
            mostrarMensajeAgendamiento(resultado.mensaje, "correcto");
            await cargarCitasDelDia();
        } else {
            mostrarMensajeAgendamiento(resultado.mensaje, "error");
        }

    } catch (error) {
        console.error("Error al cancelar cita:", error);
        mostrarMensajeAgendamiento("Error de conexión al cancelar la cita.", "error");
    }
}

/* ==========================
   UTILIDADES
========================== */

function obtenerFechaConsultaCitas() {
    const fechaConsulta = document.getElementById("fechaConsultaCitas");

    if (fechaConsulta && fechaConsulta.value) {
        return fechaConsulta.value;
    }

    return document.getElementById("fechaCita")?.value || obtenerFechaHoyISO();
}

function sincronizarFechaConsulta(fecha) {
    const fechaConsulta = document.getElementById("fechaConsultaCitas");

    if (fechaConsulta && fecha) {
        fechaConsulta.value = fecha;
    }
}

function actualizarEstadoBotonAgendarPorFecha() {
    const btn = document.getElementById("btnAbrirModalEstudios");
    const fecha = document.getElementById("fechaCita")?.value;

    if (!btn || !fecha) {
        return;
    }

    if (rolUsuarioActual === "Recepcion" && esFechaPasada(fecha)) {
        btn.disabled = true;
        btn.textContent = "No disponible para fecha pasada";
        btn.title = "Recepción no puede agendar en fechas anteriores.";
        return;
    }

    btn.disabled = false;
    btn.textContent = "Agregar estudios y registrar";
    btn.title = "";
}

function puedeModificarCita(cita) {
    if (!cita) {
        return false;
    }

    if (cita.estado === "Cancelado") {
        return false;
    }

    if (rolUsuarioActual === "Admin") {
        return true;
    }

    if (rolUsuarioActual === "Recepcion") {
        const hoy = obtenerFechaHoyISO();
        const fechaCita = cita.fecha;

        if (fechaCita < hoy) {
            return false;
        }

        if (fechaCita === hoy) {
            const horaInicio = formatearHora(cita.hora_inicio);
            return horaAMinutos(horaInicio) > obtenerMinutosActuales();
        }

        return true;
    }

    return false;
}

function esIdentificacionTemporal(identificacion) {
    const id = String(identificacion || "").trim();

    if (id === "") {
        return false;
    }

    if (id === "0000000000") {
        return true;
    }

    if (/^9\d{9}$/.test(id)) {
        return true;
    }

    return false;
}

function obtenerOrigenPacienteCita(cita) {
    if (!cita) {
        return "LOCAL";
    }

    const pacienteTemporal = String(cita.paciente_temporal ?? "").trim();

    if (
        pacienteTemporal === "1" ||
        pacienteTemporal.toLowerCase() === "true" ||
        pacienteTemporal.toUpperCase() === "SI"
    ) {
        return "TEMPORAL";
    }

    const origen = String(cita.origen_registro || "").toUpperCase().trim();

    if (origen === "TEMPORAL" || origen === "ORACLE" || origen === "LOCAL") {
        return origen;
    }

    const tipoIdentificacion = String(cita.tipo_identificacion || "").toUpperCase().trim();

    if (
        tipoIdentificacion.includes("TEMP") ||
        tipoIdentificacion.includes("EXTERNO") ||
        tipoIdentificacion.includes("SIN REGISTRO")
    ) {
        return "TEMPORAL";
    }

    if (esIdentificacionTemporal(cita.identificacion || cita.paciente_id)) {
        return "TEMPORAL";
    }

    return "LOCAL";
}

function limpiarFormularioRapido() {
    estudiosSeleccionados = [];
    horariosPorArea = {};
    limpiarPasoActual();

    document.getElementById("nombrePacienteRapido").value = "";
    document.getElementById("identificacionPaciente").value = "";
    document.getElementById("telefonoPacienteInput").value = "";
    document.getElementById("observacionesCita").value = "";

    const observacionesModal = document.getElementById("observacionesCitaModal");

    if (observacionesModal) {
        observacionesModal.value = "";
    }

    document.getElementById("nombrePaciente").textContent = "No seleccionado";
    document.getElementById("telefonoPaciente").textContent = "No registrado";

    document.getElementById("mensajePacienteCita").textContent = "";
    document.getElementById("mensajePacienteCita").className = "mensaje";

    actualizarEstadoBotonAgendarPorFecha();
    renderizarTodo();
}

function limpiarEstudiosModal() {
    const confirmar = confirm("¿Desea eliminar todos los estudios seleccionados?");

    if (!confirmar) return;

    estudiosSeleccionados = [];
    horariosPorArea = {};
    limpiarPasoActual();
    renderizarTodo();
}

function mostrarMensajeAgendamiento(texto, tipo) {
    const mensaje = document.getElementById("mensajeAgendamiento");
    mensaje.textContent = texto || "";
    mensaje.className = tipo ? `mensaje ${tipo}` : "mensaje";
}

function crearBotonWhatsApp(cita) {
    const telefono = normalizarTelefonoWhatsApp(cita.telefono_uso_whatsapp || cita.telefono || "");

    if (!telefono) {
        return '<span class="btn-whatsapp disabled">Sin teléfono</span>';
    }

    const nombre = cita.nombres || "paciente";
    const mensaje = `Hola ${nombre}, le recordamos su cita de imagenología para el día ${cita.fecha}. Estudios: ${cita.estudio}.`;
    const url = `https://wa.me/${telefono}?text=${encodeURIComponent(mensaje)}`;

    return `<a class="btn-whatsapp" href="${url}" target="_blank">Enviar</a>`;
}

function normalizarTelefonoWhatsApp(telefono) {
    if (!telefono) return "";

    let numero = String(telefono).replace(/\D/g, "");

    if (numero.length === 0) return "";

    if (numero.startsWith("0") && numero.length === 10) {
        numero = "593" + numero.substring(1);
    }

    return numero;
}

function obtenerClaseSemaforo(cita) {
    if (cita.estado === "Cancelado") return "rojo";
    if (cita.estado !== "Agendado") return "rojo";
    return cita.estado_semaforo || "verde";
}

function obtenerPeriodoHora(hora) {
    const min = horaAMinutos(hora);

    if (min >= 0 && min < 360) return "madrugada";
    if (min >= 360 && min < 720) return "manana";
    if (min >= 720 && min < 1080) return "tarde";
    return "noche";
}

function obtenerFechaHoyISO() {
    const hoy = new Date();
    const yyyy = hoy.getFullYear();
    const mm = String(hoy.getMonth() + 1).padStart(2, "0");
    const dd = String(hoy.getDate()).padStart(2, "0");

    return `${yyyy}-${mm}-${dd}`;
}

function esFechaHoy(fecha) {
    return fecha === obtenerFechaHoyISO();
}

function esFechaPasada(fecha) {
    if (!fecha) return false;
    return fecha < obtenerFechaHoyISO();
}

function obtenerMinutosActuales() {
    const ahora = new Date();
    return ahora.getHours() * 60 + ahora.getMinutes();
}

function esHorarioPasadoParaRecepcion(horaInicio) {
    if (rolUsuarioActual !== "Recepcion") {
        return false;
    }

    const fecha = document.getElementById("fechaCita").value;

    if (esFechaPasada(fecha)) {
        return true;
    }

    if (!esFechaHoy(fecha)) {
        return false;
    }

    return horaAMinutos(horaInicio) <= obtenerMinutosActuales();
}

function validarBloquesNoPasadosFrontend(bloquesArea) {
    if (rolUsuarioActual !== "Recepcion") {
        return true;
    }

    const fecha = document.getElementById("fechaCita").value;

    if (esFechaPasada(fecha)) {
        return false;
    }

    if (!esFechaHoy(fecha)) {
        return true;
    }

    return !bloquesArea.some(function (bloque) {
        return horaAMinutos(bloque.hora_inicio) <= obtenerMinutosActuales();
    });
}

function formatearHora(hora) {
    if (!hora) return "";
    return String(hora).substring(0, 5);
}

function sumarMinutosHora(hora, minutos) {
    const total = horaAMinutos(hora) + Number(minutos);
    return minutosAHora(total);
}

function horaAMinutos(hora) {
    const partes = String(hora).substring(0, 5).split(":");
    return Number(partes[0]) * 60 + Number(partes[1]);
}

function minutosAHora(minutos) {
    const h = Math.floor(minutos / 60);
    const m = minutos % 60;

    return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
}

function normalizarTexto(texto) {
    return String(texto || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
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
        localStorage.removeItem(CLAVE_ULTIMA_ACTIVIDAD);
        alert("Error de conexión al cerrar sesión.");
    }
}