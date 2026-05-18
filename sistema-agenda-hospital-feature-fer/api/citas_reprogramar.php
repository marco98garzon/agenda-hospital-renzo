<?php
header("Content-Type: application/json; charset=UTF-8");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");

date_default_timezone_set("America/Guayaquil");

session_start();

if (!isset($_SESSION["usuario_id"])) {
    responder(false, "Sesión no activa");
}

$rol = $_SESSION["rol"] ?? "";

if (!in_array($rol, ["Admin", "Recepcion"])) {
    responder(false, "No tiene permisos para reprogramar citas");
}

require_once "conexion.php";

$datos = json_decode(file_get_contents("php://input"), true);

if (!is_array($datos)) {
    $datos = [];
}

$id = intval($datos["id"] ?? 0);
$fecha = trim($datos["fecha"] ?? "");
$observaciones = trim($datos["observaciones"] ?? "");
$bloques_area = $datos["bloques_area"] ?? [];

if ($id <= 0) {
    responder(false, "Cita no válida");
}

if ($fecha === "") {
    responder(false, "Debe seleccionar una fecha");
}

if (!is_array($bloques_area) || count($bloques_area) === 0) {
    responder(false, "Debe seleccionar estudios y horarios por área");
}

function responder($success, $mensaje, $extra = []) {
    echo json_encode(array_merge([
        "success" => $success,
        "mensaje" => $mensaje
    ], $extra), JSON_UNESCAPED_UNICODE);
    exit;
}

function limpiarIds($ids) {
    $limpios = [];

    if (!is_array($ids)) {
        return $limpios;
    }

    foreach ($ids as $id) {
        $id = intval($id);

        if ($id > 0 && !in_array($id, $limpios)) {
            $limpios[] = $id;
        }
    }

    return $limpios;
}

function normalizarHora($hora) {
    $hora = trim($hora);

    if ($hora === "") {
        return "";
    }

    return substr($hora, 0, 5);
}

function horaAMinutos($hora) {
    $partes = explode(":", substr($hora, 0, 5));

    if (count($partes) < 2) {
        return -1;
    }

    return intval($partes[0]) * 60 + intval($partes[1]);
}

function minutosAHora($minutos) {
    $h = floor($minutos / 60);
    $m = $minutos % 60;

    return str_pad($h, 2, "0", STR_PAD_LEFT) . ":" . str_pad($m, 2, "0", STR_PAD_LEFT);
}

function hayCruce($inicioA, $finA, $inicioB, $finB) {
    return ($inicioA < $finB) && ($finA > $inicioB);
}

function obtenerMinutosActuales() {
    return intval(date("H")) * 60 + intval(date("i"));
}

function recepcionNoPuedeModificarCitaActual($rol, $fechaCita, $horaInicioCita) {
    if ($rol !== "Recepcion") {
        return false;
    }

    $hoy = date("Y-m-d");

    if ($fechaCita < $hoy) {
        return true;
    }

    if ($fechaCita > $hoy) {
        return false;
    }

    $minutosActuales = obtenerMinutosActuales();
    $minutosCita = horaAMinutos($horaInicioCita);

    return $minutosCita <= $minutosActuales;
}

function recepcionNoPuedeReprogramarAHorario($rol, $fechaNueva, $horaInicioNueva) {
    if ($rol !== "Recepcion") {
        return false;
    }

    $hoy = date("Y-m-d");

    if ($fechaNueva < $hoy) {
        return true;
    }

    if ($fechaNueva > $hoy) {
        return false;
    }

    $minutosActuales = obtenerMinutosActuales();
    $minutosNuevoHorario = horaAMinutos($horaInicioNueva);

    return $minutosNuevoHorario <= $minutosActuales;
}

try {
    /*
        Se consulta la cita antes de hacer cualquier cambio.
        Esto permite validar estado, fecha/hora actual y permisos por rol.
    */
    $stmtCita = $conexion->prepare("
        SELECT 
            id,
            paciente_id,
            fecha,
            hora_inicio,
            hora_fin,
            estado
        FROM citas
        WHERE id = ?
        LIMIT 1
    ");
    $stmtCita->execute([$id]);
    $cita = $stmtCita->fetch(PDO::FETCH_ASSOC);

    if (!$cita) {
        responder(false, "La cita no existe");
    }

    if ($cita["estado"] === "Cancelado") {
        responder(false, "No se puede reprogramar una cita cancelada");
    }

    /*
        Seguridad:
        Recepción no puede reprogramar citas pasadas ni citas de hoy que ya iniciaron.
        Admin sí puede hacerlo por necesidad operativa.
    */
    if (recepcionNoPuedeModificarCitaActual($rol, $cita["fecha"], $cita["hora_inicio"])) {
        responder(false, "Recepción solo puede consultar citas pasadas o ya iniciadas. No puede reprogramarlas.");
    }

    /*
        Seguridad:
        Recepción no puede reprogramar hacia fechas pasadas.
        Admin sí puede hacerlo.
    */
    if ($rol === "Recepcion" && $fecha < date("Y-m-d")) {
        responder(false, "Recepción no puede reprogramar citas a fechas pasadas.");
    }

    $paciente_id = $cita["paciente_id"];

    $idsTodos = [];

    foreach ($bloques_area as $bloque) {
        $idsBloque = limpiarIds($bloque["estudios_ids"] ?? []);

        foreach ($idsBloque as $idEstudio) {
            if (in_array($idEstudio, $idsTodos)) {
                responder(false, "Un estudio fue seleccionado más de una vez");
            }

            $idsTodos[] = $idEstudio;
        }
    }

    if (count($idsTodos) === 0) {
        responder(false, "Debe seleccionar al menos un estudio");
    }

    $placeholders = implode(",", array_fill(0, count($idsTodos), "?"));

    $stmtEstudios = $conexion->prepare("
        SELECT id, nombre, area, duracion_base_min, bloques_base
        FROM estudios
        WHERE id IN ($placeholders)
        AND activo = 1
    ");
    $stmtEstudios->execute($idsTodos);

    $estudiosEncontrados = $stmtEstudios->fetchAll(PDO::FETCH_ASSOC);

    if (count($estudiosEncontrados) !== count($idsTodos)) {
        responder(false, "Uno o más estudios no existen o están inactivos");
    }

    $mapaEstudios = [];

    foreach ($estudiosEncontrados as $estudio) {
        $mapaEstudios[intval($estudio["id"])] = $estudio;
    }

    $detalleEstudios = [];
    $bloquesCalculados = [];
    $duracionTotal = 0;
    $bloquesTotal = 0;
    $horaInicioGeneralMin = null;
    $horaFinGeneralMin = null;

    foreach ($bloques_area as $bloque) {
        $areaPayload = trim($bloque["area"] ?? "");
        $horaInicioBloque = normalizarHora($bloque["hora_inicio"] ?? "");
        $idsBloque = limpiarIds($bloque["estudios_ids"] ?? []);

        if ($areaPayload === "" || $horaInicioBloque === "" || count($idsBloque) === 0) {
            responder(false, "Cada área debe tener estudios y hora seleccionada");
        }

        $inicioBloqueMin = horaAMinutos($horaInicioBloque);

        if ($inicioBloqueMin < 0 || $inicioBloqueMin >= 1440) {
            responder(false, "La hora seleccionada no es válida");
        }

        /*
            Seguridad:
            Recepción no puede reprogramar hacia horarios pasados del día actual.
            Se valida cada bloque de área.
        */
        if (recepcionNoPuedeReprogramarAHorario($rol, $fecha, $horaInicioBloque)) {
            responder(false, "Recepción no puede reprogramar citas a horarios pasados.");
        }

        $cursorMin = $inicioBloqueMin;
        $areaReal = null;
        $duracionBloque = 0;
        $estudiosDetalleBloque = [];

        foreach ($idsBloque as $idEstudio) {
            $estudio = $mapaEstudios[$idEstudio] ?? null;

            if (!$estudio) {
                responder(false, "No se encontró información de uno de los estudios");
            }

            if ($areaReal === null) {
                $areaReal = $estudio["area"];
            }

            if ($estudio["area"] !== $areaReal) {
                responder(false, "Un bloque de área contiene estudios de áreas diferentes");
            }

            if ($areaPayload !== $areaReal) {
                responder(false, "El área enviada no coincide con el área real del estudio");
            }

            $duracionEstudio = intval($estudio["duracion_base_min"]);

            if ($duracionEstudio <= 0) {
                responder(false, "Un estudio no tiene duración válida");
            }

            $inicioEstudioMin = $cursorMin;
            $finEstudioMin = $cursorMin + $duracionEstudio;

            if ($finEstudioMin > 1440) {
                responder(false, "Un bloque de estudios supera el límite del día");
            }

            $horaInicioEstudio = minutosAHora($inicioEstudioMin);
            $horaFinEstudio = minutosAHora($finEstudioMin);

            $detalle = [
                "estudio_id" => intval($estudio["id"]),
                "nombre" => $estudio["nombre"],
                "area" => $estudio["area"],
                "duracion_min" => $duracionEstudio,
                "bloques_base" => intval($estudio["bloques_base"]),
                "hora_inicio" => $horaInicioEstudio,
                "hora_fin" => $horaFinEstudio,
                "inicio_min" => $inicioEstudioMin,
                "fin_min" => $finEstudioMin
            ];

            $detalleEstudios[] = $detalle;
            $estudiosDetalleBloque[] = $detalle;

            $cursorMin = $finEstudioMin;
            $duracionBloque += $duracionEstudio;
            $duracionTotal += $duracionEstudio;
            $bloquesTotal += intval($estudio["bloques_base"]);
        }

        $finBloqueMin = $cursorMin;

        $bloquesCalculados[] = [
            "area" => $areaReal,
            "hora_inicio" => $horaInicioBloque,
            "hora_fin" => minutosAHora($finBloqueMin),
            "inicio_min" => $inicioBloqueMin,
            "fin_min" => $finBloqueMin,
            "duracion_min" => $duracionBloque,
            "estudios" => $estudiosDetalleBloque
        ];

        if ($horaInicioGeneralMin === null || $inicioBloqueMin < $horaInicioGeneralMin) {
            $horaInicioGeneralMin = $inicioBloqueMin;
        }

        if ($horaFinGeneralMin === null || $finBloqueMin > $horaFinGeneralMin) {
            $horaFinGeneralMin = $finBloqueMin;
        }
    }

    for ($i = 0; $i < count($bloquesCalculados); $i++) {
        for ($j = $i + 1; $j < count($bloquesCalculados); $j++) {
            if (
                hayCruce(
                    $bloquesCalculados[$i]["inicio_min"],
                    $bloquesCalculados[$i]["fin_min"],
                    $bloquesCalculados[$j]["inicio_min"],
                    $bloquesCalculados[$j]["fin_min"]
                )
            ) {
                responder(false, "El paciente tiene horarios cruzados entre áreas");
            }
        }
    }

    foreach ($bloquesCalculados as $bloque) {
        $stmtCruceArea = $conexion->prepare("
            SELECT COUNT(DISTINCT c.id) AS total
            FROM citas c
            LEFT JOIN cita_estudios ce ON ce.cita_id = c.id
            LEFT JOIN estudios e ON e.id = c.estudio_id
            WHERE c.fecha = ?
            AND c.estado <> 'Cancelado'
            AND c.id <> ?
            AND (
                (
                    ce.area = ?
                    AND ce.hora_inicio IS NOT NULL
                    AND ce.hora_fin IS NOT NULL
                    AND ce.hora_inicio < ?
                    AND ce.hora_fin > ?
                )
                OR
                (
                    ce.id IS NULL
                    AND e.area = ?
                    AND c.hora_inicio < ?
                    AND c.hora_fin > ?
                )
            )
        ");

        $stmtCruceArea->execute([
            $fecha,
            $id,
            $bloque["area"],
            $bloque["hora_fin"],
            $bloque["hora_inicio"],
            $bloque["area"],
            $bloque["hora_fin"],
            $bloque["hora_inicio"]
        ]);

        $totalArea = intval(($stmtCruceArea->fetch(PDO::FETCH_ASSOC)["total"] ?? 0));

        if ($totalArea > 0) {
            responder(false, "El horario seleccionado ya está ocupado para el área {$bloque["area"]}");
        }
    }

    foreach ($bloquesCalculados as $bloque) {
        $stmtCrucePaciente = $conexion->prepare("
            SELECT COUNT(DISTINCT c.id) AS total
            FROM citas c
            LEFT JOIN cita_estudios ce ON ce.cita_id = c.id
            WHERE c.fecha = ?
            AND c.estado <> 'Cancelado'
            AND c.id <> ?
            AND c.paciente_id = ?
            AND (
                (
                    ce.hora_inicio IS NOT NULL
                    AND ce.hora_fin IS NOT NULL
                    AND ce.hora_inicio < ?
                    AND ce.hora_fin > ?
                )
                OR
                (
                    ce.id IS NULL
                    AND c.hora_inicio < ?
                    AND c.hora_fin > ?
                )
            )
        ");

        $stmtCrucePaciente->execute([
            $fecha,
            $id,
            $paciente_id,
            $bloque["hora_fin"],
            $bloque["hora_inicio"],
            $bloque["hora_fin"],
            $bloque["hora_inicio"]
        ]);

        $totalPaciente = intval(($stmtCrucePaciente->fetch(PDO::FETCH_ASSOC)["total"] ?? 0));

        if ($totalPaciente > 0) {
            responder(false, "El paciente ya tiene otro estudio en ese horario");
        }
    }

    if ($bloquesTotal <= 0) {
        $bloquesTotal = intval(ceil($duracionTotal / 20));
    }

    $horaInicioGeneral = minutosAHora($horaInicioGeneralMin);
    $horaFinGeneral = minutosAHora($horaFinGeneralMin);
    $estudioPrincipalId = intval($detalleEstudios[0]["estudio_id"]);

    $conexion->beginTransaction();

    $stmtActualizar = $conexion->prepare("
        UPDATE citas
        SET estudio_id = :estudio_id,
            fecha = :fecha,
            hora_inicio = :hora_inicio,
            hora_fin = :hora_fin,
            bloques = :bloques,
            duracion_min = :duracion_min,
            observaciones = :observaciones,
            estado = 'Agendado',
            estado_semaforo = 'verde',
            actualizado_en = NOW()
        WHERE id = :id
    ");

    $stmtActualizar->execute([
        ":estudio_id" => $estudioPrincipalId,
        ":fecha" => $fecha,
        ":hora_inicio" => $horaInicioGeneral,
        ":hora_fin" => $horaFinGeneral,
        ":bloques" => $bloquesTotal,
        ":duracion_min" => $duracionTotal,
        ":observaciones" => $observaciones,
        ":id" => $id
    ]);

    $stmtEliminar = $conexion->prepare("
        DELETE FROM cita_estudios
        WHERE cita_id = ?
    ");
    $stmtEliminar->execute([$id]);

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

    foreach ($detalleEstudios as $detalle) {
        $stmtInsertDetalle->execute([
            ":cita_id" => $id,
            ":estudio_id" => $detalle["estudio_id"],
            ":duracion_min" => $detalle["duracion_min"],
            ":area" => $detalle["area"],
            ":hora_inicio" => $detalle["hora_inicio"],
            ":hora_fin" => $detalle["hora_fin"]
        ]);
    }

    $conexion->commit();

    responder(true, "Cita reprogramada correctamente", [
        "cita_id" => $id,
        "hora_inicio" => $horaInicioGeneral,
        "hora_fin" => $horaFinGeneral,
        "duracion_total" => $duracionTotal
    ]);

} catch (PDOException $e) {
    if ($conexion->inTransaction()) {
        $conexion->rollBack();
    }

    error_log("Error citas_reprogramar.php: " . $e->getMessage());

    http_response_code(500);

    responder(false, "Error al reprogramar la cita");
}
?>