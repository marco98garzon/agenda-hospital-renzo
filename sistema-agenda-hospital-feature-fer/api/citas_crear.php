<?php
header("Content-Type: application/json; charset=UTF-8");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");

date_default_timezone_set("America/Guayaquil");

session_start();

if (!isset($_SESSION["usuario_id"])) {
    responder(false, "Sesión no activa");
}

$rolSesion = $_SESSION["rol"] ?? "";

if (!in_array($rolSesion, ["Admin", "Recepcion"])) {
    responder(false, "No tiene permisos para crear citas");
}

require_once "conexion.php";

$datos = json_decode(file_get_contents("php://input"), true);

if (!is_array($datos)) {
    responder(false, "Datos inválidos");
}

$pacienteNombre = trim($datos["paciente_nombre"] ?? "");
$identificacion = trim($datos["identificacion"] ?? "");
$telefono = trim($datos["telefono"] ?? "");
$fecha = trim($datos["fecha"] ?? "");
$observaciones = trim($datos["observaciones"] ?? "");
$bloquesArea = $datos["bloques_area"] ?? [];

$creadoPor = $_SESSION["cedula"] ?? $_SESSION["usuario_id"] ?? null;

function responder($success, $mensaje, $extra = []) {
    echo json_encode(array_merge([
        "success" => $success,
        "mensaje" => $mensaje
    ], $extra), JSON_UNESCAPED_UNICODE);
    exit;
}

function fechaValida($fecha) {
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $fecha)) {
        return false;
    }

    $partes = explode("-", $fecha);

    return checkdate(
        intval($partes[1]),
        intval($partes[2]),
        intval($partes[0])
    );
}

function horaAMinutos($hora) {
    $hora = substr(trim($hora), 0, 5);
    $partes = explode(":", $hora);

    if (count($partes) < 2) {
        return -1;
    }

    if (!is_numeric($partes[0]) || !is_numeric($partes[1])) {
        return -1;
    }

    $hh = intval($partes[0]);
    $mm = intval($partes[1]);

    if ($hh < 0 || $hh > 23 || $mm < 0 || $mm > 59) {
        return -1;
    }

    return $hh * 60 + $mm;
}

function minutosAHora($minutos) {
    $horas = floor($minutos / 60);
    $mins = $minutos % 60;

    return str_pad($horas, 2, "0", STR_PAD_LEFT) . ":" . str_pad($mins, 2, "0", STR_PAD_LEFT);
}

function sumarMinutosAHora($hora, $minutos) {
    return minutosAHora(horaAMinutos($hora) + intval($minutos));
}

function hayCruce($inicioA, $finA, $inicioB, $finB) {
    return ($inicioA < $finB) && ($finA > $inicioB);
}

function esFechaPasadaRecepcion($rol, $fecha) {
    if ($rol !== "Recepcion") {
        return false;
    }

    return $fecha < date("Y-m-d");
}

function esHorarioPasadoRecepcion($rol, $fecha, $horaInicio) {
    if ($rol !== "Recepcion") {
        return false;
    }

    $hoy = date("Y-m-d");

    if ($fecha < $hoy) {
        return true;
    }

    if ($fecha > $hoy) {
        return false;
    }

    $minutosActuales = intval(date("H")) * 60 + intval(date("i"));
    $minutosHorario = horaAMinutos($horaInicio);

    return $minutosHorario <= $minutosActuales;
}

function dividirNombrePaciente($nombreCompleto) {
    $nombreCompleto = trim(preg_replace('/\s+/', ' ', $nombreCompleto));

    if ($nombreCompleto === "") {
        return [
            "nombres" => "",
            "apellidos" => ""
        ];
    }

    $partes = explode(" ", $nombreCompleto);

    if (count($partes) === 1) {
        return [
            "nombres" => $partes[0],
            "apellidos" => "Sin apellido"
        ];
    }

    if (count($partes) === 2) {
        return [
            "nombres" => $partes[0],
            "apellidos" => $partes[1]
        ];
    }

    $nombres = $partes[0] . " " . $partes[1];
    $apellidos = implode(" ", array_slice($partes, 2));

    return [
        "nombres" => $nombres,
        "apellidos" => $apellidos
    ];
}

function generarIdentificacionTemporal($conexion) {
    do {
        $temporal = "9" . str_pad(strval(random_int(0, 999999999)), 9, "0", STR_PAD_LEFT);

        $stmt = $conexion->prepare("
            SELECT identificacion
            FROM pacientes
            WHERE identificacion = :identificacion
            LIMIT 1
        ");

        $stmt->execute([
            ":identificacion" => $temporal
        ]);

        $existe = $stmt->fetch(PDO::FETCH_ASSOC);

    } while ($existe);

    return $temporal;
}

function tablaTieneColumna($conexion, $tabla, $columna) {
    $stmt = $conexion->prepare("
        SELECT COUNT(*) AS total
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = :tabla
        AND COLUMN_NAME = :columna
    ");

    $stmt->execute([
        ":tabla" => $tabla,
        ":columna" => $columna
    ]);

    $resultado = $stmt->fetch(PDO::FETCH_ASSOC);

    return intval($resultado["total"] ?? 0) > 0;
}

function esIdentificacionTemporal($identificacion) {
    $id = trim(strval($identificacion));

    if ($id === "0000000000") {
        return true;
    }

    if (preg_match('/^9\d{9}$/', $id)) {
        return true;
    }

    return false;
}

function obtenerOrigenPaciente($paciente) {
    $origen = strtoupper(trim($paciente["origen_registro"] ?? ""));
    $tipoIdentificacion = strtoupper(trim($paciente["tipo_identificacion"] ?? ""));
    $identificacion = trim(strval($paciente["identificacion"] ?? ""));

    if ($origen === "ORACLE") {
        return "ORACLE";
    }

    if ($origen === "TEMPORAL") {
        return "TEMPORAL";
    }

    if (esIdentificacionTemporal($identificacion)) {
        return "TEMPORAL";
    }

    if (
        strpos($tipoIdentificacion, "TEMP") !== false ||
        strpos($tipoIdentificacion, "EXTERNO") !== false ||
        strpos($tipoIdentificacion, "SIN REGISTRO") !== false ||
        strpos($tipoIdentificacion, "SIN_IDENTIFICACION") !== false
    ) {
        return "TEMPORAL";
    }

    return "LOCAL";
}

if ($pacienteNombre === "") {
    responder(false, "Debe ingresar el nombre del paciente");
}

if ($fecha === "" || !fechaValida($fecha)) {
    responder(false, "Debe seleccionar una fecha válida");
}

if (!is_array($bloquesArea) || count($bloquesArea) === 0) {
    responder(false, "Debe agregar al menos un estudio con horario");
}

if (esFechaPasadaRecepcion($rolSesion, $fecha)) {
    responder(false, "Recepción no puede agendar citas en fechas pasadas");
}

try {
    $conexion->beginTransaction();

    $tieneHoraDetalle = tablaTieneColumna($conexion, "cita_estudios", "hora_inicio") &&
                        tablaTieneColumna($conexion, "cita_estudios", "hora_fin");

    if (!$tieneHoraDetalle) {
        $conexion->rollBack();

        responder(false, "La tabla cita_estudios necesita las columnas hora_inicio y hora_fin para registrar varios estudios por cita. Ejecute primero la migración de horarios por estudio.");
    }

    $tieneOrigenRegistro = tablaTieneColumna($conexion, "pacientes", "origen_registro");

    /*
        1. Crear o recuperar paciente
    */
    $identificacionOriginalVacia = ($identificacion === "");

    if ($identificacionOriginalVacia) {
        $identificacion = generarIdentificacionTemporal($conexion);
    }

    $esTemporalNuevo = $identificacionOriginalVacia || esIdentificacionTemporal($identificacion);

    if ($esTemporalNuevo) {
        $tipoIdentificacion = "TEMPORAL";
        $origenRegistroNuevo = "TEMPORAL";
    } else {
        $tipoIdentificacion = preg_match('/^\d{10}$/', $identificacion) ? "Cedula" : "Pasaporte";
        $origenRegistroNuevo = "LOCAL";
    }

    $nombreDividido = dividirNombrePaciente($pacienteNombre);
    $nombresPaciente = $nombreDividido["nombres"];
    $apellidosPaciente = $nombreDividido["apellidos"];

    $campoOrigenPaciente = $tieneOrigenRegistro
        ? "origen_registro"
        : "''";

    $stmtPaciente = $conexion->prepare("
        SELECT 
            identificacion,
            tipo_identificacion,
            nombres,
            apellidos,
            telefono,
            $campoOrigenPaciente AS origen_registro
        FROM pacientes
        WHERE identificacion = :identificacion
        LIMIT 1
    ");

    $stmtPaciente->execute([
        ":identificacion" => $identificacion
    ]);

    $pacienteExiste = $stmtPaciente->fetch(PDO::FETCH_ASSOC);

    if ($pacienteExiste) {
        $origenPacienteExistente = obtenerOrigenPaciente($pacienteExiste);

        /*
            Seguridad:
            Si el paciente ya existe y es TEMPORAL, Recepción y Admin pueden corregir
            nombre y teléfono porque no es un paciente oficial.
        */
        if ($origenPacienteExistente === "TEMPORAL") {
            $stmtActualizarPaciente = $conexion->prepare("
                UPDATE pacientes
                SET nombres = :nombres,
                    apellidos = :apellidos,
                    telefono = :telefono
                WHERE identificacion = :identificacion
            ");

            $stmtActualizarPaciente->execute([
                ":nombres" => $nombresPaciente,
                ":apellidos" => $apellidosPaciente,
                ":telefono" => $telefono,
                ":identificacion" => $identificacion
            ]);
        }

        /*
            Seguridad:
            Si el paciente existe como LOCAL u ORACLE, no se modifican sus datos personales
            desde la creación de la cita. Solo se usará telefono_contacto en la cita.
        */

    } else {
        if ($tieneOrigenRegistro) {
            $stmtInsertPaciente = $conexion->prepare("
                INSERT INTO pacientes (
                    identificacion,
                    tipo_identificacion,
                    nombres,
                    apellidos,
                    telefono,
                    fecha_nacimiento,
                    observaciones,
                    origen_registro
                ) VALUES (
                    :identificacion,
                    :tipo_identificacion,
                    :nombres,
                    :apellidos,
                    :telefono,
                    NULL,
                    '',
                    :origen_registro
                )
            ");

            $stmtInsertPaciente->execute([
                ":identificacion" => $identificacion,
                ":tipo_identificacion" => $tipoIdentificacion,
                ":nombres" => $nombresPaciente,
                ":apellidos" => $apellidosPaciente,
                ":telefono" => $telefono,
                ":origen_registro" => $origenRegistroNuevo
            ]);

        } else {
            $stmtInsertPaciente = $conexion->prepare("
                INSERT INTO pacientes (
                    identificacion,
                    tipo_identificacion,
                    nombres,
                    apellidos,
                    telefono,
                    fecha_nacimiento,
                    observaciones
                ) VALUES (
                    :identificacion,
                    :tipo_identificacion,
                    :nombres,
                    :apellidos,
                    :telefono,
                    NULL,
                    ''
                )
            ");

            $stmtInsertPaciente->execute([
                ":identificacion" => $identificacion,
                ":tipo_identificacion" => $tipoIdentificacion,
                ":nombres" => $nombresPaciente,
                ":apellidos" => $apellidosPaciente,
                ":telefono" => $telefono
            ]);
        }
    }

    /*
        2. Preparar estudios, horarios y validaciones por área
    */
    $detallesEstudios = [];
    $primerEstudioId = null;

    $horaInicioGeneralMin = null;
    $horaFinGeneralMin = null;
    $duracionTotalEstudios = 0;
    $bloquesTotales = 0;

    $idsEstudiosGlobal = [];
    $areasGlobal = [];

    foreach ($bloquesArea as $bloque) {
        $area = trim($bloque["area"] ?? "");
        $horaInicioBloque = trim($bloque["hora_inicio"] ?? "");
        $estudiosIds = $bloque["estudios_ids"] ?? [];

        if ($area === "") {
            throw new Exception("Uno de los bloques no tiene área");
        }

        if (isset($areasGlobal[$area])) {
            throw new Exception("El área " . $area . " fue enviada más de una vez");
        }

        $areasGlobal[$area] = true;

        if ($horaInicioBloque === "" || !preg_match('/^\d{2}:\d{2}$/', $horaInicioBloque)) {
            throw new Exception("Debe seleccionar horario para el área " . $area);
        }

        $inicioBloqueMin = horaAMinutos($horaInicioBloque);

        if ($inicioBloqueMin < 0 || $inicioBloqueMin >= 1440) {
            throw new Exception("La hora seleccionada para el área " . $area . " no es válida");
        }

        if (esHorarioPasadoRecepcion($rolSesion, $fecha, $horaInicioBloque)) {
            throw new Exception("Recepción no puede agendar horarios pasados del día actual");
        }

        if (!is_array($estudiosIds) || count($estudiosIds) === 0) {
            throw new Exception("El área " . $area . " no tiene estudios asignados");
        }

        $cursorHora = $horaInicioBloque;
        $duracionBloqueArea = 0;

        foreach ($estudiosIds as $estudioId) {
            $estudioId = intval($estudioId);

            if ($estudioId <= 0) {
                throw new Exception("Estudio no válido");
            }

            if (in_array($estudioId, $idsEstudiosGlobal)) {
                throw new Exception("Un estudio fue seleccionado más de una vez");
            }

            $idsEstudiosGlobal[] = $estudioId;

            $stmtEstudio = $conexion->prepare("
                SELECT 
                    id,
                    nombre,
                    area,
                    duracion_base_min,
                    bloques_base,
                    activo
                FROM estudios
                WHERE id = :id
                LIMIT 1
            ");

            $stmtEstudio->execute([
                ":id" => $estudioId
            ]);

            $estudio = $stmtEstudio->fetch(PDO::FETCH_ASSOC);

            if (!$estudio) {
                throw new Exception("Uno de los estudios seleccionados no existe");
            }

            if (intval($estudio["activo"]) !== 1) {
                throw new Exception("El estudio " . $estudio["nombre"] . " está inactivo");
            }

            if ($estudio["area"] !== $area) {
                throw new Exception("El estudio " . $estudio["nombre"] . " no pertenece al área " . $area);
            }

            $duracionEstudio = intval($estudio["duracion_base_min"]);

            if ($duracionEstudio <= 0) {
                throw new Exception("El estudio " . $estudio["nombre"] . " no tiene una duración válida");
            }

            $horaInicioEstudio = $cursorHora;
            $inicioEstudioMin = horaAMinutos($horaInicioEstudio);
            $finEstudioMin = $inicioEstudioMin + $duracionEstudio;

            if ($finEstudioMin > 1440) {
                throw new Exception("El bloque de estudios del área " . $area . " supera el límite del día");
            }

            $horaFinEstudio = minutosAHora($finEstudioMin);

            $detallesEstudios[] = [
                "estudio_id" => $estudioId,
                "nombre" => $estudio["nombre"],
                "area" => $area,
                "duracion_min" => $duracionEstudio,
                "hora_inicio" => $horaInicioEstudio,
                "hora_fin" => $horaFinEstudio
            ];

            if ($primerEstudioId === null) {
                $primerEstudioId = $estudioId;
            }

            $duracionTotalEstudios += $duracionEstudio;
            $bloquesTotales += intval($estudio["bloques_base"] ?? 0);

            $cursorHora = $horaFinEstudio;
            $duracionBloqueArea += $duracionEstudio;
        }

        $finBloqueMin = $inicioBloqueMin + $duracionBloqueArea;
        $horaFinBloque = minutosAHora($finBloqueMin);

        if ($horaInicioGeneralMin === null || $inicioBloqueMin < $horaInicioGeneralMin) {
            $horaInicioGeneralMin = $inicioBloqueMin;
        }

        if ($horaFinGeneralMin === null || $finBloqueMin > $horaFinGeneralMin) {
            $horaFinGeneralMin = $finBloqueMin;
        }

        /*
            3. Validar cruce por área con citas existentes activas
        */
        $sqlCrucesDetalle = "
            SELECT 
                c.id,
                ce.hora_inicio,
                ce.hora_fin,
                ce.area,
                c.estado
            FROM cita_estudios ce
            INNER JOIN citas c ON ce.cita_id = c.id
            WHERE c.fecha = :fecha
            AND ce.area = :area
            AND c.estado <> 'Cancelado'
        ";

        $stmtCrucesDetalle = $conexion->prepare($sqlCrucesDetalle);

        $stmtCrucesDetalle->execute([
            ":fecha" => $fecha,
            ":area" => $area
        ]);

        $crucesDetalle = $stmtCrucesDetalle->fetchAll(PDO::FETCH_ASSOC);

        foreach ($crucesDetalle as $cruce) {
            $cruceInicio = horaAMinutos($cruce["hora_inicio"]);
            $cruceFin = horaAMinutos($cruce["hora_fin"]);

            if (hayCruce($inicioBloqueMin, $finBloqueMin, $cruceInicio, $cruceFin)) {
                throw new Exception("El área " . $area . " ya tiene una cita en ese horario");
            }
        }

        /*
            Compatibilidad con citas antiguas que no tengan detalle en cita_estudios.
        */
        $sqlCrucesLegacy = "
            SELECT 
                c.id,
                c.hora_inicio,
                c.hora_fin,
                e.area,
                c.estado
            FROM citas c
            INNER JOIN estudios e ON c.estudio_id = e.id
            WHERE c.fecha = :fecha
            AND e.area = :area
            AND c.estado <> 'Cancelado'
            AND NOT EXISTS (
                SELECT 1
                FROM cita_estudios ce
                WHERE ce.cita_id = c.id
            )
        ";

        $stmtCrucesLegacy = $conexion->prepare($sqlCrucesLegacy);

        $stmtCrucesLegacy->execute([
            ":fecha" => $fecha,
            ":area" => $area
        ]);

        $crucesLegacy = $stmtCrucesLegacy->fetchAll(PDO::FETCH_ASSOC);

        foreach ($crucesLegacy as $cruce) {
            $cruceInicio = horaAMinutos($cruce["hora_inicio"]);
            $cruceFin = horaAMinutos($cruce["hora_fin"]);

            if (hayCruce($inicioBloqueMin, $finBloqueMin, $cruceInicio, $cruceFin)) {
                throw new Exception("El área " . $area . " ya tiene una cita en ese horario");
            }
        }

        /*
            Seguridad adicional:
            validar que el mismo paciente no tenga otro estudio cruzado en cualquier área.
        */
        $stmtCrucePaciente = $conexion->prepare("
            SELECT COUNT(DISTINCT c.id) AS total
            FROM citas c
            LEFT JOIN cita_estudios ce ON ce.cita_id = c.id
            WHERE c.fecha = :fecha
            AND c.estado <> 'Cancelado'
            AND c.paciente_id = :paciente_id
            AND (
                (
                    ce.hora_inicio IS NOT NULL
                    AND ce.hora_fin IS NOT NULL
                    AND ce.hora_inicio < :hora_fin_detalle
                    AND ce.hora_fin > :hora_inicio_detalle
                )
                OR
                (
                    ce.id IS NULL
                    AND c.hora_inicio < :hora_fin_legacy
                    AND c.hora_fin > :hora_inicio_legacy
                )
            )
        ");

        $stmtCrucePaciente->execute([
            ":fecha" => $fecha,
            ":paciente_id" => $identificacion,
            ":hora_fin_detalle" => $horaFinBloque,
            ":hora_inicio_detalle" => $horaInicioBloque,
            ":hora_fin_legacy" => $horaFinBloque,
            ":hora_inicio_legacy" => $horaInicioBloque
        ]);

        $totalPaciente = intval(($stmtCrucePaciente->fetch(PDO::FETCH_ASSOC)["total"] ?? 0));

        if ($totalPaciente > 0) {
            throw new Exception("El paciente ya tiene otro estudio en ese horario");
        }
    }

    if ($primerEstudioId === null) {
        throw new Exception("Debe seleccionar al menos un estudio");
    }

    $horaInicioGeneral = minutosAHora($horaInicioGeneralMin);
    $horaFinGeneral = minutosAHora($horaFinGeneralMin);
    $duracionGeneral = $horaFinGeneralMin - $horaInicioGeneralMin;

    if ($bloquesTotales <= 0) {
        $bloquesTotales = max(1, ceil($duracionTotalEstudios / 20));
    }

    /*
        4. Insertar cita principal
    */
    $stmtInsertCita = $conexion->prepare("
        INSERT INTO citas (
            paciente_id,
            estudio_id,
            fecha,
            hora_inicio,
            hora_fin,
            bloques,
            duracion_min,
            override_manual,
            motivo_override,
            prioridad,
            estado,
            estado_semaforo,
            recordatorio_enviado,
            telefono_contacto,
            observaciones,
            creado_por
        ) VALUES (
            :paciente_id,
            :estudio_id,
            :fecha,
            :hora_inicio,
            :hora_fin,
            :bloques,
            :duracion_min,
            0,
            '',
            'Normal',
            'Agendado',
            'verde',
            0,
            :telefono_contacto,
            :observaciones,
            :creado_por
        )
    ");

    $stmtInsertCita->execute([
        ":paciente_id" => $identificacion,
        ":estudio_id" => $primerEstudioId,
        ":fecha" => $fecha,
        ":hora_inicio" => $horaInicioGeneral,
        ":hora_fin" => $horaFinGeneral,
        ":bloques" => $bloquesTotales,
        ":duracion_min" => $duracionGeneral,
        ":telefono_contacto" => $telefono,
        ":observaciones" => $observaciones,
        ":creado_por" => $creadoPor
    ]);

    $citaId = intval($conexion->lastInsertId());

    /*
        5. Insertar detalle de estudios
    */
    $stmtInsertDetalle = $conexion->prepare("
        INSERT INTO cita_estudios (
            cita_id,
            estudio_id,
            duracion_min,
            area,
            hora_inicio,
            hora_fin
        ) VALUES (
            :cita_id,
            :estudio_id,
            :duracion_min,
            :area,
            :hora_inicio,
            :hora_fin
        )
    ");

    foreach ($detallesEstudios as $detalle) {
        $stmtInsertDetalle->execute([
            ":cita_id" => $citaId,
            ":estudio_id" => $detalle["estudio_id"],
            ":duracion_min" => $detalle["duracion_min"],
            ":area" => $detalle["area"],
            ":hora_inicio" => $detalle["hora_inicio"],
            ":hora_fin" => $detalle["hora_fin"]
        ]);
    }

    $conexion->commit();

    responder(true, "Cita registrada correctamente", [
        "cita_id" => $citaId,
        "paciente_id" => $identificacion
    ]);

} catch (Exception $e) {
    if ($conexion->inTransaction()) {
        $conexion->rollBack();
    }

    http_response_code(500);

    responder(false, "Error al registrar la cita", [
        "detalle" => $e->getMessage()
    ]);
}
?>