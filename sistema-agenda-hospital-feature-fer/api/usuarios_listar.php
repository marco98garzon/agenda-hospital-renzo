<?php
header("Content-Type: application/json; charset=UTF-8");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");

session_start();

if (!isset($_SESSION["usuario_id"])) {
    responder(false, "Sesión no activa");
}

if (($_SESSION["rol"] ?? "") !== "Admin") {
    responder(false, "No tiene permisos para listar usuarios");
}

require_once "conexion.php";

function responder($success, $mensaje, $extra = []) {
    echo json_encode(array_merge([
        "success" => $success,
        "mensaje" => $mensaje
    ], $extra), JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $stmt = $conexion->prepare("
        SELECT 
            cedula,
            nombres,
            apellidos,
            celular,
            correo,
            usuario,
            rol,
            activo,
            creado_en,
            actualizado_en
        FROM usuarios
        ORDER BY nombres ASC, apellidos ASC
    ");

    $stmt->execute();
    $usuarios = $stmt->fetchAll(PDO::FETCH_ASSOC);

    responder(true, "Usuarios listados correctamente", [
        "usuarios" => $usuarios
    ]);

} catch (PDOException $e) {
    error_log("Error usuarios_listar.php: " . $e->getMessage());

    http_response_code(500);

    responder(false, "Error al listar usuarios");
}
?>