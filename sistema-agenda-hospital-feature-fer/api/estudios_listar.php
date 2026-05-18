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

require_once "conexion.php";

$rol = $_SESSION["rol"] ?? "";

/*
    Si se usa desde agendamiento más adelante, se podrá pedir solo activos.
    Por ahora, desde el módulo Estudios, el Admin verá todos.
*/
$soloActivos = $_GET["solo_activos"] ?? "0";

try {
    if ($soloActivos === "1") {
        $sql = "SELECT id, nombre, area, duracion_base_min, bloques_base, activo
                FROM estudios
                WHERE activo = 1
                ORDER BY area ASC, nombre ASC";
    } else {
        if ($rol !== "Admin") {
            echo json_encode([
                "success" => false,
                "mensaje" => "No tiene permisos para listar todos los estudios"
            ]);
            exit;
        }

        $sql = "SELECT id, nombre, area, duracion_base_min, bloques_base, activo
                FROM estudios
                ORDER BY area ASC, nombre ASC";
    }

    $stmt = $conexion->prepare($sql);
    $stmt->execute();

    $estudios = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode([
        "success" => true,
        "estudios" => $estudios
    ]);

} catch (PDOException $e) {
    http_response_code(500);

    echo json_encode([
        "success" => false,
        "mensaje" => "Error al listar estudios"
    ]);
}
?>