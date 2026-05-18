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
    responder(false, "No tiene permisos para actualizar citas");
}

require_once "conexion.php";

$datos = json_decode(file_get_contents("php://input"), true);

if (!is_array($datos)) {
    responder(false, "Datos inválidos");
}

$id = intval($datos["id"] ?? 0);
$nombrePaciente = trim($datos["nombre_paciente"] ?? "");
$telefono = trim($datos["telefono"] ?? "");
$observaciones = trim($datos["observaciones"] ?? "");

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

function recepcionNoPuedeModificarPorFechaHora($rol, $fecha, $horaInicio) {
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

function tablaTieneColumna($conexion, $tabla, $columna) {
    $stmt = $conexion->prepare("
        SELECT COUNT(*) AS total
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = :tabla
          AND COLUMN_NAME = :columna
    ");

    $stmt->execute([
        ":tabla" => $tabla,
        ":columna" => $columna
    ]);

    $resultado = $stmt->fetch(PDO::FETCH_ASSOC);

    return intval($resultado["total"] ?? 0) > 0;
}

function dividirNombrePaciente($nombreCompleto) {
    $nombreCompleto = trim(preg_replace('/\s+/', ' ', $nombreCompleto));

    if ($nombreCompleto === "") {
        return [
            "nombres" => "",
            "apellidos" => ""
        ];
    }

    $partes = explode(" ", $nombreCompleto);

    if (count($partes) === 1) {
        return [
            "nombres" => $partes[0],
            "apellidos" => "Sin apellido"
        ];
    }

    if (count($partes) === 2) {
        return [
            "nombres" => $partes[0],
            "apellidos" => $partes[1]
        ];
    }

    return [
        "nombres" => $partes[0] . " " . $partes[1],
        "apellidos" => implode(" ", array_slice($partes, 2))
    ];
}

function esIdentificacionTemporal($identificacion) {
    $id = trim(strval($identificacion));

    if ($id === "0000000000") {
        return true;
    }

    if (preg_match('/^9\d{9}$/', $id)) {
        return true;
    }

    return false;
}

function obtenerOrigenPaciente($paciente) {
    $origen = strtoupper(trim($paciente["origen_registro"] ?? ""));
    $tipoIdentificacion = strtoupper(trim($paciente["tipo_identificacion"] ?? ""));
    $identificacion = trim(strval($paciente["identificacion"] ?? $paciente["paciente_id"] ?? ""));

    /*
        ORACLE siempre se respeta porque sus datos vienen de una base externa
        y no deben modificarse desde recepción.
    */
    if ($origen === "ORACLE") {
        return "ORACLE";
    }

    /*
        TEMPORAL explícito siempre se respeta.
    */
    if ($origen === "TEMPORAL") {
        return "TEMPORAL";
    }

    /*
        Si la identificación fue generada por el sistema para pacientes sin registro,
        se considera TEMPORAL aunque en origen_registro venga como LOCAL.
        Esto corrige el caso de pacientes externos creados solo con nombre.
    */
    if (esIdentificacionTemporal($identificacion)) {
        return "TEMPORAL";
    }

    /*
        Compatibilidad por si en algún momento se guarda el tipo como temporal,
        externo o sin registro.
    */
    if (
        strpos($tipoIdentificacion, "TEMP") !== false ||
        strpos($tipoIdentificacion, "EXTERNO") !== false ||
        strpos($tipoIdentificacion, "SIN REGISTRO") !== false ||
        strpos($tipoIdentificacion, "SIN_IDENTIFICACION") !== false
    ) {
        return "TEMPORAL";
    }

    /*
        Si llega como LOCAL y no cumple ninguna regla temporal,
        se mantiene como paciente local registrado.
    */
    if ($origen === "LOCAL") {
        return "LOCAL";
    }

    return "LOCAL";
}

try {
    $tieneOrigenRegistro = tablaTieneColumna($conexion, "pacientes", "origen_registro");
    $tieneTelefonoContacto = tablaTieneColumna($conexion, "citas", "telefono_contacto");

    $campoOrigen = $tieneOrigenRegistro
        ? "p.origen_registro"
        : "''";

    $campoTelefonoContacto = $tieneTelefonoContacto
        ? "c.telefono_contacto"
        : "''";

    $stmtCita = $conexion->prepare("
        SELECT 
            c.id,
            c.paciente_id,
            c.fecha,
            c.hora_inicio,
            c.estado,
            c.observaciones,
            $campoTelefonoContacto AS telefono_contacto,
            p.identificacion,
            p.tipo_identificacion,
            p.nombres,
            p.apellidos,
            p.telefono,
            $campoOrigen AS origen_registro
        FROM citas c
        INNER JOIN pacientes p ON c.paciente_id = p.identificacion
        WHERE c.id = :id
        LIMIT 1
    ");

    $stmtCita->execute([
        ":id" => $id
    ]);

    $cita = $stmtCita->fetch(PDO::FETCH_ASSOC);

    if (!$cita) {
        responder(false, "La cita no existe");
    }

    if ($cita["estado"] === "Cancelado") {
        responder(false, "No se puede editar una cita cancelada");
    }

    if (recepcionNoPuedeModificarPorFechaHora($rol, $cita["fecha"], $cita["hora_inicio"])) {
        responder(false, "Recepción solo puede consultar citas pasadas o ya iniciadas. No puede editarlas.");
    }

    $origen = obtenerOrigenPaciente($cita);

    $conexion->beginTransaction();

    /*
        Observaciones:
        Admin y Recepción pueden actualizar observaciones siempre que la cita sea modificable por fecha/hora.
    */
    $stmtObs = $conexion->prepare("
        UPDATE citas
        SET observaciones = :observaciones,
            actualizado_en = NOW()
        WHERE id = :id
    ");

    $stmtObs->execute([
        ":observaciones" => $observaciones,
        ":id" => $id
    ]);

    /*
        Paciente temporal:
        Recepción y Admin pueden corregir nombre y teléfono.
    */
    if ($origen === "TEMPORAL") {
        if ($nombrePaciente === "") {
            throw new Exception("Debe ingresar el nombre del paciente temporal");
        }

        $nombreDividido = dividirNombrePaciente($nombrePaciente);

        $stmtPaciente = $conexion->prepare("
            UPDATE pacientes
            SET nombres = :nombres,
                apellidos = :apellidos,
                telefono = :telefono
            WHERE identificacion = :identificacion
        ");

        $stmtPaciente->execute([
            ":nombres" => $nombreDividido["nombres"],
            ":apellidos" => $nombreDividido["apellidos"],
            ":telefono" => $telefono,
            ":identificacion" => $cita["identificacion"]
        ]);
    }

    /*
        Paciente local:
        Solo Admin puede modificar datos personales.
    */
    else if ($origen === "LOCAL") {
        if ($rol === "Admin") {
            if ($nombrePaciente === "") {
                throw new Exception("Debe ingresar el nombre del paciente");
            }

            $nombreDividido = dividirNombrePaciente($nombrePaciente);

            $stmtPaciente = $conexion->prepare("
                UPDATE pacientes
                SET nombres = :nombres,
                    apellidos = :apellidos,
                    telefono = :telefono
                WHERE identificacion = :identificacion
            ");

            $stmtPaciente->execute([
                ":nombres" => $nombreDividido["nombres"],
                ":apellidos" => $nombreDividido["apellidos"],
                ":telefono" => $telefono,
                ":identificacion" => $cita["identificacion"]
            ]);
        }
    }

    /*
        Paciente ORACLE:
        No se modifican datos oficiales.
        Si no tiene teléfono oficial y existe telefono_contacto en citas,
        se guarda solo como teléfono operativo de la cita.
    */
    else if ($origen === "ORACLE") {
        $telefonoOficial = trim($cita["telefono"] ?? "");

        if ($telefonoOficial === "" && $tieneTelefonoContacto) {
            $stmtContacto = $conexion->prepare("
                UPDATE citas
                SET telefono_contacto = :telefono_contacto,
                    actualizado_en = NOW()
                WHERE id = :id
            ");

            $stmtContacto->execute([
                ":telefono_contacto" => $telefono,
                ":id" => $id
            ]);
        }
    }

    $conexion->commit();

    responder(true, "Datos de la cita actualizados correctamente", [
        "origen_detectado" => $origen,
        "identificacion" => $cita["identificacion"],
        "tipo_identificacion" => $cita["tipo_identificacion"]
    ]);

} catch (Exception $e) {
    if ($conexion->inTransaction()) {
        $conexion->rollBack();
    }

    error_log("Error citas_actualizar_datos.php: " . $e->getMessage());

    http_response_code(500);

    responder(false, "Error al actualizar la cita", [
        "detalle" => $e->getMessage()
    ]);
}
?>