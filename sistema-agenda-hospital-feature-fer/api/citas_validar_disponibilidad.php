<?php
header("Content-Type: application/json; charset=UTF-8");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");

session_start();

if (!isset($_SESSION["usuario_id"])) {
    echo json_encode([
        "success" => false,
        "mensaje" => "Sesión no activa"
    ]);
    exit;
}

$rol = $_SESSION["rol"] ?? "";

if (!in_array($rol, ["Admin", "Recepcion"])) {
    echo json_encode([
        "success" => false,
        "mensaje" => "No tiene permisos para validar disponibilidad"
    ]);
    exit;
}

require_once "conexion.php";

$datos = json_decode(file_get_contents("php://input"), true);

$estudio_id = intval($datos["estudio_id"] ?? 0);
$fecha = trim($datos["fecha"] ?? "");
$hora_inicio = trim($datos["hora_inicio"] ?? "");
$hora_fin = trim($datos["hora_fin"] ?? "");
$duracion_min = intval($datos["duracion_min"] ?? 0);

if ($estudio_id <= 0 || $fecha === "" || $hora_inicio === "" || $hora_fin === "" || $duracion_min <= 0) {
    echo json_encode([
        "success" => false,
        "mensaje" => "Datos incompletos para validar disponibilidad"
    ]);
    exit;
}

try {
    $sqlEstudio = "SELECT id, nombre, area 
                   FROM estudios 
                   WHERE id = :id AND activo = 1 
                   LIMIT 1";

    $stmtEstudio = $conexion->prepare($sqlEstudio);
    $stmtEstudio->bindParam(":id", $estudio_id, PDO::PARAM_INT);
    $stmtEstudio->execute();

    $estudio = $stmtEstudio->fetch(PDO::FETCH_ASSOC);

    if (!$estudio) {
        echo json_encode([
            "success" => false,
            "mensaje" => "El estudio seleccionado no existe o está inactivo"
        ]);
        exit;
    }

    $area = $estudio["area"];

    $sqlCitas = "SELECT COUNT(*) AS total
                 FROM citas c
                 INNER JOIN estudios e ON c.estudio_id = e.id
                 WHERE c.fecha = :fecha
                 AND e.area = :area
                 AND c.estado <> 'Cancelado'
                 AND c.hora_inicio < :hora_fin
                 AND c.hora_fin > :hora_inicio";

    $stmtCitas = $conexion->prepare($sqlCitas);
    $stmtCitas->bindParam(":fecha", $fecha);
    $stmtCitas->bindParam(":area", $area);
    $stmtCitas->bindParam(":hora_inicio", $hora_inicio);
    $stmtCitas->bindParam(":hora_fin", $hora_fin);
    $stmtCitas->execute();

    $resultadoCitas = $stmtCitas->fetch(PDO::FETCH_ASSOC);
    $totalCitas = intval($resultadoCitas["total"] ?? 0);

    if ($totalCitas > 0) {
        echo json_encode([
            "success" => true,
            "disponible" => false,
            "mensaje" => "Ya existe una cita en esa área y horario. Puede usar prioridad Sobregendado si corresponde."
        ]);
        exit;
    }

    $sqlBloqueos = "SELECT COUNT(*) AS total
                    FROM bloqueos
                    WHERE fecha = :fecha
                    AND area = :area
                    AND hora_inicio < :hora_fin
                    AND hora_fin > :hora_inicio";

    $stmtBloqueos = $conexion->prepare($sqlBloqueos);
    $stmtBloqueos->bindParam(":fecha", $fecha);
    $stmtBloqueos->bindParam(":area", $area);
    $stmtBloqueos->bindParam(":hora_inicio", $hora_inicio);
    $stmtBloqueos->bindParam(":hora_fin", $hora_fin);
    $stmtBloqueos->execute();

    $resultadoBloqueos = $stmtBloqueos->fetch(PDO::FETCH_ASSOC);
    $totalBloqueos = intval($resultadoBloqueos["total"] ?? 0);

    if ($totalBloqueos > 0) {
        echo json_encode([
            "success" => true,
            "disponible" => false,
            "mensaje" => "Existe un bloqueo administrativo para esa área y horario."
        ]);
        exit;
    }

    echo json_encode([
        "success" => true,
        "disponible" => true,
        "mensaje" => "Horario disponible para agendar la cita"
    ]);

} catch (PDOException $e) {
    http_response_code(500);

    echo json_encode([
        "success" => false,
        "mensaje" => "Error al validar disponibilidad"
    ]);
}
?>