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
        "mensaje" => "No tiene permisos para guardar estudios"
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

$id = trim($datos["id"] ?? "");
$nombre = trim($datos["nombre"] ?? "");
$area = trim($datos["area"] ?? "");
$duracion_base_min = intval($datos["duracion_base_min"] ?? 0);

$areasPermitidas = [
    "Rayos X",
    "TAC",
    "Resonancia",
    "Ecografia",
    "Mamografia",
    "Arco en C",
    "Otro"
];

if ($nombre === "" || $area === "" || $duracion_base_min <= 0) {
    echo json_encode([
        "success" => false,
        "mensaje" => "Complete todos los campos obligatorios"
    ]);
    exit;
}

if (!in_array($area, $areasPermitidas)) {
    echo json_encode([
        "success" => false,
        "mensaje" => "El área seleccionada no es válida"
    ]);
    exit;
}

if ($duracion_base_min < 5 || $duracion_base_min > 240) {
    echo json_encode([
        "success" => false,
        "mensaje" => "La duración debe estar entre 5 y 240 minutos"
    ]);
    exit;
}

/*
    Los bloques base se calculan internamente para no mostrar ese dato al usuario.
    Usamos bloques aproximados de 20 minutos.
    Ejemplos:
    15 o 20 min = 1 bloque
    30 o 40 min = 2 bloques
    60 min = 3 bloques
*/
$bloques_base = max(1, ceil($duracion_base_min / 20));

try {
    if ($id === "") {
        // Validar duplicado al crear
        $sqlDuplicado = "SELECT id 
                         FROM estudios 
                         WHERE nombre = :nombre 
                         LIMIT 1";

        $stmtDuplicado = $conexion->prepare($sqlDuplicado);
        $stmtDuplicado->bindParam(":nombre", $nombre);
        $stmtDuplicado->execute();

        if ($stmtDuplicado->fetch(PDO::FETCH_ASSOC)) {
            echo json_encode([
                "success" => false,
                "mensaje" => "Ya existe un estudio con ese nombre"
            ]);
            exit;
        }

        $sql = "INSERT INTO estudios 
                    (nombre, area, duracion_base_min, bloques_base, activo)
                VALUES
                    (:nombre, :area, :duracion_base_min, :bloques_base, 1)";

        $stmt = $conexion->prepare($sql);
        $stmt->bindParam(":nombre", $nombre);
        $stmt->bindParam(":area", $area);
        $stmt->bindParam(":duracion_base_min", $duracion_base_min, PDO::PARAM_INT);
        $stmt->bindParam(":bloques_base", $bloques_base, PDO::PARAM_INT);
        $stmt->execute();

        echo json_encode([
            "success" => true,
            "mensaje" => "Estudio registrado correctamente"
        ]);
        exit;

    } else {
        // Validar que el estudio exista
        $sqlExiste = "SELECT id 
                      FROM estudios 
                      WHERE id = :id 
                      LIMIT 1";

        $stmtExiste = $conexion->prepare($sqlExiste);
        $stmtExiste->bindParam(":id", $id, PDO::PARAM_INT);
        $stmtExiste->execute();

        if (!$stmtExiste->fetch(PDO::FETCH_ASSOC)) {
            echo json_encode([
                "success" => false,
                "mensaje" => "El estudio que intenta actualizar no existe"
            ]);
            exit;
        }

        // Validar duplicado al editar
        $sqlDuplicado = "SELECT id 
                         FROM estudios 
                         WHERE nombre = :nombre 
                         AND id <> :id
                         LIMIT 1";

        $stmtDuplicado = $conexion->prepare($sqlDuplicado);
        $stmtDuplicado->bindParam(":nombre", $nombre);
        $stmtDuplicado->bindParam(":id", $id, PDO::PARAM_INT);
        $stmtDuplicado->execute();

        if ($stmtDuplicado->fetch(PDO::FETCH_ASSOC)) {
            echo json_encode([
                "success" => false,
                "mensaje" => "Ya existe otro estudio con ese nombre"
            ]);
            exit;
        }

        $sql = "UPDATE estudios
                SET nombre = :nombre,
                    area = :area,
                    duracion_base_min = :duracion_base_min,
                    bloques_base = :bloques_base
                WHERE id = :id";

        $stmt = $conexion->prepare($sql);
        $stmt->bindParam(":nombre", $nombre);
        $stmt->bindParam(":area", $area);
        $stmt->bindParam(":duracion_base_min", $duracion_base_min, PDO::PARAM_INT);
        $stmt->bindParam(":bloques_base", $bloques_base, PDO::PARAM_INT);
        $stmt->bindParam(":id", $id, PDO::PARAM_INT);
        $stmt->execute();

        echo json_encode([
            "success" => true,
            "mensaje" => "Estudio actualizado correctamente"
        ]);
        exit;
    }

} catch (PDOException $e) {
    http_response_code(500);

    echo json_encode([
        "success" => false,
        "mensaje" => "Error al guardar el estudio"
    ]);
}
?>