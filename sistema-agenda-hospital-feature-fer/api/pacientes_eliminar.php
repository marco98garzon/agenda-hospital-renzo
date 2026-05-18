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
        "mensaje" => "No tiene permisos para eliminar pacientes"
    ]);
    exit;
}

require_once "conexion.php";

$datos = json_decode(file_get_contents("php://input"), true);

$identificacion = trim($datos["identificacion"] ?? "");

if ($identificacion === "") {
    echo json_encode([
        "success" => false,
        "mensaje" => "Identificación no válida"
    ]);
    exit;
}

try {
    $sqlBuscar = "SELECT identificacion 
                  FROM pacientes 
                  WHERE identificacion = :identificacion 
                  LIMIT 1";

    $stmtBuscar = $conexion->prepare($sqlBuscar);
    $stmtBuscar->bindParam(":identificacion", $identificacion);
    $stmtBuscar->execute();

    $paciente = $stmtBuscar->fetch(PDO::FETCH_ASSOC);

    if (!$paciente) {
        echo json_encode([
            "success" => false,
            "mensaje" => "El paciente no existe"
        ]);
        exit;
    }

    /*
        Seguridad:
        No se elimina un paciente si ya tiene citas asociadas.
        Esto evita dañar el historial de agendamiento.
    */
    $sqlCitas = "SELECT COUNT(*) AS total 
                 FROM citas 
                 WHERE paciente_id = :identificacion";

    $stmtCitas = $conexion->prepare($sqlCitas);
    $stmtCitas->bindParam(":identificacion", $identificacion);
    $stmtCitas->execute();

    $resultadoCitas = $stmtCitas->fetch(PDO::FETCH_ASSOC);
    $totalCitas = intval($resultadoCitas["total"] ?? 0);

    if ($totalCitas > 0) {
        echo json_encode([
            "success" => false,
            "mensaje" => "No se puede eliminar este paciente porque ya tiene citas asociadas."
        ]);
        exit;
    }

    $sqlEliminar = "DELETE FROM pacientes 
                    WHERE identificacion = :identificacion";

    $stmtEliminar = $conexion->prepare($sqlEliminar);
    $stmtEliminar->bindParam(":identificacion", $identificacion);
    $stmtEliminar->execute();

    echo json_encode([
        "success" => true,
        "mensaje" => "Paciente eliminado correctamente"
    ]);

} catch (PDOException $e) {
    http_response_code(500);

    echo json_encode([
        "success" => false,
        "mensaje" => "Error al eliminar el paciente"
    ]);
}
?>