<?php
header("Content-Type: application/json; charset=UTF-8");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");

session_start();

if (!isset($_SESSION["usuario_id"])) {
    responder(false, "Sesión no activa");
}

if (($_SESSION["rol"] ?? "") !== "Admin") {
    responder(false, "No tiene permisos para cambiar estado de usuarios");
}

require_once "conexion.php";

$datos = json_decode(file_get_contents("php://input"), true);

$cedula = trim($datos["cedula"] ?? "");
$activo = intval($datos["activo"] ?? 0);

function responder($success, $mensaje, $extra = []) {
    echo json_encode(array_merge([
        "success" => $success,
        "mensaje" => $mensaje
    ], $extra), JSON_UNESCAPED_UNICODE);
    exit;
}

if (!preg_match('/^\d{10}$/', $cedula)) {
    responder(false, "Cédula no válida");
}

if ($cedula === ($_SESSION["usuario_id"] ?? "")) {
    responder(false, "No puede desactivar su propio usuario");
}

try {
    $stmt = $conexion->prepare("
        UPDATE usuarios
        SET activo = :activo,
            actualizado_en = NOW()
        WHERE cedula = :cedula
    ");

    $stmt->execute([
        ":activo" => $activo,
        ":cedula" => $cedula
    ]);

    responder(true, "Estado actualizado correctamente");

} catch (PDOException $e) {
    error_log("Error usuarios_cambiar_estado.php: " . $e->getMessage());

    http_response_code(500);

    responder(false, "Error al cambiar estado del usuario");
}
?>