<?php
header("Content-Type: application/json; charset=UTF-8");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");

date_default_timezone_set("America/Guayaquil");

session_start();

if (!isset($_SESSION["usuario_id"])) {
    responder(false, "Sesión no activa");
}

$rol = $_SESSION["rol"] ?? "";

if (!in_array($rol, ["Admin", "Recepcion"])) {
    responder(false, "No tiene permisos para cancelar citas");
}

require_once "conexion.php";

$datos = json_decode(file_get_contents("php://input"), true);

if (!is_array($datos)) {
    responder(false, "Datos inválidos");
}

$id = intval($datos["id"] ?? 0);

if ($id <= 0) {
    responder(false, "Cita no válida");
}

function responder($success, $mensaje, $extra = []) {
    echo json_encode(array_merge([
        "success" => $success,
        "mensaje" => $mensaje
    ], $extra), JSON_UNESCAPED_UNICODE);
    exit;
}

function horaAMinutos($hora) {
    $hora = substr($hora, 0, 5);
    $partes = explode(":", $hora);

    if (count($partes) < 2) {
        return 0;
    }

    return intval($partes[0]) * 60 + intval($partes[1]);
}

function recepcionNoPuedeCancelar($rol, $fecha, $horaInicio) {
    if ($rol !== "Recepcion") {
        return false;
    }

    $hoy = date("Y-m-d");

    if ($fecha < $hoy) {
        return true;
    }

    if ($fecha > $hoy) {
        return false;
    }

    $minutosActuales = intval(date("H")) * 60 + intval(date("i"));
    $minutosCita = horaAMinutos($horaInicio);

    return $minutosCita <= $minutosActuales;
}

try {
    /*
        Primero se consulta la cita.
        Esto evita cancelar directamente sin validar fecha, hora, estado y rol.
    */
    $sqlCita = "SELECT 
                    id,
                    fecha,
                    hora_inicio,
                    hora_fin,
                    estado
                FROM citas
                WHERE id = :id
                LIMIT 1";

    $stmtCita = $conexion->prepare($sqlCita);
    $stmtCita->bindParam(":id", $id, PDO::PARAM_INT);
    $stmtCita->execute();

    $cita = $stmtCita->fetch(PDO::FETCH_ASSOC);

    if (!$cita) {
        responder(false, "La cita no existe");
    }

    if ($cita["estado"] === "Cancelado") {
        responder(false, "La cita ya se encuentra cancelada");
    }

    if (recepcionNoPuedeCancelar($rol, $cita["fecha"], $cita["hora_inicio"])) {
        responder(false, "Recepción solo puede consultar citas pasadas o ya iniciadas. No puede cancelarlas.");
    }

    /*
        Si pasa las validaciones, se cancela la cita.
    */
    $sql = "UPDATE citas
            SET estado = 'Cancelado',
                estado_semaforo = 'rojo',
                actualizado_en = NOW()
            WHERE id = :id";

    $stmt = $conexion->prepare($sql);
    $stmt->bindParam(":id", $id, PDO::PARAM_INT);
    $stmt->execute();

    responder(true, "Cita cancelada correctamente. El horario vuelve a estar disponible.");

} catch (PDOException $e) {
    error_log("Error citas_cancelar.php: " . $e->getMessage());

    http_response_code(500);

    responder(false, "Error al cancelar la cita");
}
?>