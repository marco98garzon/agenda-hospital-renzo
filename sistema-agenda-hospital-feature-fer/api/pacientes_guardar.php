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
        "mensaje" => "No tiene permisos para guardar pacientes"
    ]);
    exit;
}

require_once "conexion.php";

$datos = json_decode(file_get_contents("php://input"), true);

if (!$datos) {
    echo json_encode([
        "success" => false,
        "mensaje" => "No se recibieron datos"
    ]);
    exit;
}

$identificacion = trim($datos["identificacion"] ?? "");
$tipo_identificacion = trim($datos["tipo_identificacion"] ?? "");
$nombres = trim($datos["nombres"] ?? "");
$apellidos = trim($datos["apellidos"] ?? "");
$telefono = trim($datos["telefono"] ?? "");
$fecha_nacimiento = trim($datos["fecha_nacimiento"] ?? "");
$observaciones = trim($datos["observaciones"] ?? "");

$tiposPermitidos = ["Cédula", "Pasaporte", "RUC", "Otro"];

if ($identificacion === "" || $tipo_identificacion === "" || $nombres === "" || $apellidos === "") {
    echo json_encode([
        "success" => false,
        "mensaje" => "Complete los campos obligatorios"
    ]);
    exit;
}

if (!in_array($tipo_identificacion, $tiposPermitidos)) {
    echo json_encode([
        "success" => false,
        "mensaje" => "El tipo de identificación no es válido"
    ]);
    exit;
}

if (strlen($identificacion) < 5 || strlen($identificacion) > 20) {
    echo json_encode([
        "success" => false,
        "mensaje" => "La identificación debe tener entre 5 y 20 caracteres"
    ]);
    exit;
}

if ($fecha_nacimiento === "") {
    $fecha_nacimiento = null;
}

try {
    $sqlBuscar = "SELECT identificacion 
                  FROM pacientes 
                  WHERE identificacion = :identificacion 
                  LIMIT 1";

    $stmtBuscar = $conexion->prepare($sqlBuscar);
    $stmtBuscar->bindParam(":identificacion", $identificacion);
    $stmtBuscar->execute();

    $existe = $stmtBuscar->fetch(PDO::FETCH_ASSOC);

    if ($existe) {
        $sql = "UPDATE pacientes
                SET tipo_identificacion = :tipo_identificacion,
                    nombres = :nombres,
                    apellidos = :apellidos,
                    telefono = :telefono,
                    fecha_nacimiento = :fecha_nacimiento,
                    observaciones = :observaciones
                WHERE identificacion = :identificacion";

        $stmt = $conexion->prepare($sql);
        $stmt->bindParam(":tipo_identificacion", $tipo_identificacion);
        $stmt->bindParam(":nombres", $nombres);
        $stmt->bindParam(":apellidos", $apellidos);
        $stmt->bindParam(":telefono", $telefono);
        $stmt->bindParam(":fecha_nacimiento", $fecha_nacimiento);
        $stmt->bindParam(":observaciones", $observaciones);
        $stmt->bindParam(":identificacion", $identificacion);
        $stmt->execute();

        echo json_encode([
            "success" => true,
            "mensaje" => "Paciente actualizado correctamente"
        ]);
        exit;
    }

    $sql = "INSERT INTO pacientes
                (identificacion, tipo_identificacion, nombres, apellidos, telefono, fecha_nacimiento, observaciones)
            VALUES
                (:identificacion, :tipo_identificacion, :nombres, :apellidos, :telefono, :fecha_nacimiento, :observaciones)";

    $stmt = $conexion->prepare($sql);
    $stmt->bindParam(":identificacion", $identificacion);
    $stmt->bindParam(":tipo_identificacion", $tipo_identificacion);
    $stmt->bindParam(":nombres", $nombres);
    $stmt->bindParam(":apellidos", $apellidos);
    $stmt->bindParam(":telefono", $telefono);
    $stmt->bindParam(":fecha_nacimiento", $fecha_nacimiento);
    $stmt->bindParam(":observaciones", $observaciones);
    $stmt->execute();

    echo json_encode([
        "success" => true,
        "mensaje" => "Paciente registrado correctamente"
    ]);

} catch (PDOException $e) {
    http_response_code(500);

    echo json_encode([
        "success" => false,
        "mensaje" => "Error al guardar el paciente"
    ]);
}
?>