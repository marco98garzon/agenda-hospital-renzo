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
    responder(false, "No tiene permisos para consultar horarios");
}

require_once "conexion.php";

$fecha = trim($_GET["fecha"] ?? "");
$area = trim($_GET["area"] ?? "");
$duracion_min = intval($_GET["duracion_min"] ?? 0);
$cita_id_excluir = intval($_GET["cita_id_excluir"] ?? 0);

if ($fecha === "" || $area === "" || $duracion_min <= 0) {
    responder(false, "Debe enviar fecha, área y duración");
}

if (!fechaValida($fecha)) {
    responder(false, "La fecha enviada no es válida");
}

if ($duracion_min > 1440) {
    responder(false, "La duración enviada no es válida");
}

if ($rol === "Recepcion" && $fecha < date("Y-m-d")) {
    responder(false, "Recepción no puede consultar horarios para agendar en fechas pasadas");
}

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

function convertirHoraAMinutos($hora) {
    $partes = explode(":", substr($hora, 0, 5));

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

function convertirMinutosAHora($minutos) {
    $horas = floor($minutos / 60);
    $mins = $minutos % 60;

    return str_pad($horas, 2, "0", STR_PAD_LEFT) . ":" . str_pad($mins, 2, "0", STR_PAD_LEFT);
}

function obtenerMinutosActuales() {
    return intval(date("H")) * 60 + intval(date("i"));
}

function horarioPasadoParaRecepcion($rol, $fecha, $horaInicio) {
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

    $minutosHorario = convertirHoraAMinutos($horaInicio);
    $minutosActuales = obtenerMinutosActuales();

    return $minutosHorario <= $minutosActuales;
}

try {
    $bloquesOcupados = [];

    $sqlDetalle = "SELECT 
                        ce.cita_id,
                        ce.hora_inicio,
                        ce.hora_fin
                   FROM cita_estudios ce
                   INNER JOIN citas c ON c.id = ce.cita_id
                   WHERE c.fecha = ?
                   AND c.estado <> 'Cancelado'
                   AND ce.area = ?
                   AND ce.hora_inicio IS NOT NULL
                   AND ce.hora_fin IS NOT NULL";

    $paramsDetalle = [$fecha, $area];

    if ($cita_id_excluir > 0) {
        $sqlDetalle .= " AND c.id <> ?";
        $paramsDetalle[] = $cita_id_excluir;
    }

    $stmtDetalle = $conexion->prepare($sqlDetalle);
    $stmtDetalle->execute($paramsDetalle);

    foreach ($stmtDetalle->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $bloquesOcupados[] = [
            "id" => intval($row["cita_id"]),
            "hora_inicio" => $row["hora_inicio"],
            "hora_fin" => $row["hora_fin"]
        ];
    }

    $sqlLegacy = "SELECT 
                    c.id,
                    c.hora_inicio,
                    c.hora_fin
                  FROM citas c
                  INNER JOIN estudios e ON c.estudio_id = e.id
                  WHERE c.fecha = ?
                  AND c.estado <> 'Cancelado'
                  AND e.area = ?
                  AND NOT EXISTS (
                        SELECT 1 
                        FROM cita_estudios ce2 
                        WHERE ce2.cita_id = c.id
                        AND ce2.hora_inicio IS NOT NULL
                  )";

    $paramsLegacy = [$fecha, $area];

    if ($cita_id_excluir > 0) {
        $sqlLegacy .= " AND c.id <> ?";
        $paramsLegacy[] = $cita_id_excluir;
    }

    $stmtLegacy = $conexion->prepare($sqlLegacy);
    $stmtLegacy->execute($paramsLegacy);

    foreach ($stmtLegacy->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $bloquesOcupados[] = [
            "id" => intval($row["id"]),
            "hora_inicio" => $row["hora_inicio"],
            "hora_fin" => $row["hora_fin"]
        ];
    }

    $inicioJornada = 0;
    $finJornada = 24 * 60;
    $intervalo = 10;

    $horarios = [];

    for ($min = $inicioJornada; $min + $duracion_min <= $finJornada; $min += $intervalo) {
        $horaInicio = convertirMinutosAHora($min);
        $horaFin = convertirMinutosAHora($min + $duracion_min);

        $ocupado = false;
        $motivo = "";

        foreach ($bloquesOcupados as $bloque) {
            $bloqueInicio = convertirHoraAMinutos($bloque["hora_inicio"]);
            $bloqueFin = convertirHoraAMinutos($bloque["hora_fin"]);

            if ($bloqueInicio < 0 || $bloqueFin < 0) {
                continue;
            }

            if ($min < $bloqueFin && ($min + $duracion_min) > $bloqueInicio) {
                $ocupado = true;
                $motivo = "Área ocupada";
                break;
            }
        }

        $esPasadoRecepcion = horarioPasadoParaRecepcion($rol, $fecha, $horaInicio);

        if ($esPasadoRecepcion) {
            $ocupado = true;
            $motivo = "Horario pasado para recepción";
        }

        $horarios[] = [
            "hora_inicio" => $horaInicio,
            "hora_fin" => $horaFin,
            "disponible" => !$ocupado,
            "pasado_recepcion" => $esPasadoRecepcion,
            "motivo" => $motivo
        ];
    }

    responder(true, "Horarios cargados correctamente", [
        "fecha" => $fecha,
        "area" => $area,
        "duracion_min" => $duracion_min,
        "rol" => $rol,
        "horarios" => $horarios
    ]);

} catch (PDOException $e) {
    error_log("Error horarios_disponibles.php: " . $e->getMessage());

    http_response_code(500);

    responder(false, "Error al consultar horarios disponibles");
}
?>