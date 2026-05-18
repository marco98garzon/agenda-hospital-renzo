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
        "mensaje" => "No tiene permisos para eliminar estudios"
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
    $sqlBuscar = "SELECT id, nombre FROM estudios WHERE id = :id LIMIT 1";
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

    /*
        Seguridad:
        No se elimina un estudio si ya fue usado en citas.
        En ese caso, debe desactivarse.
    */
    $sqlCitas = "SELECT COUNT(*) AS total 
                 FROM citas 
                 WHERE estudio_id = :id";

    $stmtCitas = $conexion->prepare($sqlCitas);
    $stmtCitas->bindParam(":id", $id, PDO::PARAM_INT);
    $stmtCitas->execute();

    $resultadoCitas = $stmtCitas->fetch(PDO::FETCH_ASSOC);
    $totalCitas = intval($resultadoCitas["total"] ?? 0);

    if ($totalCitas > 0) {
        echo json_encode([
            "success" => false,
            "mensaje" => "No se puede eliminar este estudio porque ya tiene citas asociadas. Puede desactivarlo."
        ]);
        exit;
    }

    $sqlEliminar = "DELETE FROM estudios WHERE id = :id";
    $stmtEliminar = $conexion->prepare($sqlEliminar);
    $stmtEliminar->bindParam(":id", $id, PDO::PARAM_INT);
    $stmtEliminar->execute();

    echo json_encode([
        "success" => true,
        "mensaje" => "Estudio eliminado correctamente"
    ]);

} catch (PDOException $e) {
    http_response_code(500);

    echo json_encode([
        "success" => false,
        "mensaje" => "Error al eliminar el estudio"
    ]);
}
?>