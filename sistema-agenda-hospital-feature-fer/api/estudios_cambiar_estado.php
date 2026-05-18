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

if ($_SESSION["rol"] !== "Admin") {
    echo json_encode([
        "success" => false,
        "mensaje" => "No tiene permisos para cambiar el estado de estudios"
    ]);
    exit;
}

require_once "conexion.php";

$datos = json_decode(file_get_contents("php://input"), true);

$id = intval($datos["id"] ?? 0);

if ($id <= 0) {
    echo json_encode([
        "success" => false,
        "mensaje" => "Estudio no válido"
    ]);
    exit;
}

try {
    $sqlBuscar = "SELECT id, activo FROM estudios WHERE id = :id LIMIT 1";
    $stmtBuscar = $conexion->prepare($sqlBuscar);
    $stmtBuscar->bindParam(":id", $id, PDO::PARAM_INT);
    $stmtBuscar->execute();

    $estudio = $stmtBuscar->fetch(PDO::FETCH_ASSOC);

    if (!$estudio) {
        echo json_encode([
            "success" => false,
            "mensaje" => "El estudio no existe"
        ]);
        exit;
    }

    $nuevoEstado = ((int)$estudio["activo"] === 1) ? 0 : 1;

    $sqlActualizar = "UPDATE estudios 
                      SET activo = :activo 
                      WHERE id = :id";

    $stmtActualizar = $conexion->prepare($sqlActualizar);
    $stmtActualizar->bindParam(":activo", $nuevoEstado, PDO::PARAM_INT);
    $stmtActualizar->bindParam(":id", $id, PDO::PARAM_INT);
    $stmtActualizar->execute();

    $mensaje = $nuevoEstado === 1 
        ? "Estudio activado correctamente" 
        : "Estudio desactivado correctamente";

    echo json_encode([
        "success" => true,
        "mensaje" => $mensaje
    ]);

} catch (PDOException $e) {
    http_response_code(500);

    echo json_encode([
        "success" => false,
        "mensaje" => "Error al cambiar el estado del estudio"
    ]);
}
?>