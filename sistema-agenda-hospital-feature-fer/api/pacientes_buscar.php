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
        "mensaje" => "No tiene permisos para consultar pacientes"
    ]);
    exit;
}

require_once "conexion.php";

$identificacion = trim($_GET["identificacion"] ?? "");

if ($identificacion === "") {
    echo json_encode([
        "success" => false,
        "mensaje" => "Ingrese una identificación"
    ]);
    exit;
}

try {
    $sql = "SELECT 
                identificacion,
                tipo_identificacion,
                nombres,
                apellidos,
                telefono,
                fecha_nacimiento,
                observaciones
            FROM pacientes
            WHERE identificacion = :identificacion
            LIMIT 1";

    $stmt = $conexion->prepare($sql);
    $stmt->bindParam(":identificacion", $identificacion);
    $stmt->execute();

    $paciente = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$paciente) {
        echo json_encode([
            "success" => true,
            "existe" => false,
            "mensaje" => "Paciente no encontrado. Puede registrarlo."
        ]);
        exit;
    }

    echo json_encode([
        "success" => true,
        "existe" => true,
        "paciente" => $paciente
    ]);

} catch (PDOException $e) {
    http_response_code(500);

    echo json_encode([
        "success" => false,
        "mensaje" => "Error al buscar el paciente"
    ]);
}
?>