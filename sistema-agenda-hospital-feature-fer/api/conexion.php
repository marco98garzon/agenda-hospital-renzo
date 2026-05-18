<?php
date_default_timezone_set("America/Guayaquil");
$host = "127.0.0.1";
$puerto = "3307";
$base_datos = "db_imagenologia";
$usuario = "root";
$contrasena = "";

try {
    $conexion = new PDO(
        "mysql:host=$host;port=$puerto;dbname=$base_datos;charset=utf8mb4",
        $usuario,
        $contrasena
    );

    $conexion->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

} catch (PDOException $e) {
    http_response_code(500);

    echo json_encode([
        "success" => false,
        "mensaje" => "Error de conexión a la base de datos",
        "error" => $e->getMessage()
    ]);

    exit;
}
?>