<?php
header("Content-Type: application/json; charset=UTF-8");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");

session_start();

if (!isset($_SESSION["usuario_id"])) {
    responder(false, "Sesión no activa");
}

if (($_SESSION["rol"] ?? "") !== "Admin") {
    responder(false, "No tiene permisos para resetear contraseñas");
}

require_once "conexion.php";

$datos = json_decode(file_get_contents("php://input"), true);

$cedula = trim($datos["cedula"] ?? "");
$nuevaContrasena = trim($datos["nueva_contrasena"] ?? "");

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

if (strlen($nuevaContrasena) < 6) {
    responder(false, "La nueva contraseña debe tener al menos 6 caracteres");
}

try {
    $hash = password_hash($nuevaContrasena, PASSWORD_DEFAULT);

    $stmt = $conexion->prepare("
        UPDATE usuarios
        SET password = :password,
            actualizado_en = NOW()
        WHERE cedula = :cedula
    ");

    $stmt->execute([
        ":password" => $hash,
        ":cedula" => $cedula
    ]);

    responder(true, "Contraseña actualizada correctamente");

} catch (PDOException $e) {
    error_log("Error usuarios_reset_password.php: " . $e->getMessage());

    http_response_code(500);

    responder(false, "Error al resetear contraseña");
}
?>