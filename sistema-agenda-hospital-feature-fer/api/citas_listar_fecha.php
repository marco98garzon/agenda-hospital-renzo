<?php
header("Content-Type: application/json; charset=UTF-8");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");

date_default_timezone_set("America/Guayaquil");

session_start();

if (!isset($_SESSION["usuario_id"])) {
    echo json_encode([
        "success" => false,
        "mensaje" => "Sesión no activa"
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once "conexion.php";

$fecha = trim($_GET["fecha"] ?? "");

if ($fecha === "") {
    $fecha = date("Y-m-d");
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

function tablaExiste($conexion, $tabla) {
    $stmt = $conexion->prepare("
        SELECT COUNT(*) AS total
        FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = :tabla
    ");

    $stmt->execute([
        ":tabla" => $tabla
    ]);

    $resultado = $stmt->fetch(PDO::FETCH_ASSOC);

    return intval($resultado["total"] ?? 0) > 0;
}

function esIdentificacionTemporalPHP($identificacion, $tipoIdentificacion = "") {
    $id = trim(strval($identificacion));
    $tipo = strtoupper(trim(strval($tipoIdentificacion)));

    if ($id === "0000000000") {
        return true;
    }

    if (preg_match('/^9\d{9}$/', $id)) {
        return true;
    }

    if (
        strpos($tipo, "TEMP") !== false ||
        strpos($tipo, "EXTERNO") !== false ||
        strpos($tipo, "SIN REGISTRO") !== false
    ) {
        return true;
    }

    return false;
}

function normalizarHoraPHP($hora) {
    $hora = trim(strval($hora));

    if ($hora === "") {
        return "";
    }

    $hora = substr($hora, 0, 8);

    if (strlen($hora) === 5) {
        $hora .= ":00";
    }

    return $hora;
}

/*
|--------------------------------------------------------------------------
| Calcular semáforo dinámico
|--------------------------------------------------------------------------
| Reglas:
| - Cancelado u otro estado diferente de Agendado => rojo
| - Cita ya iniciada o pasada => rojo
| - Cita agendada que inicia en 2 horas o menos => amarillo
| - Cita agendada que inicia en más de 2 horas => verde
*/
function calcularSemaforoCita($estado, $fecha, $horaInicio) {
    $estadoNormalizado = strtoupper(trim(strval($estado)));

    if ($estadoNormalizado === "CANCELADO") {
        return "rojo";
    }

    if ($estadoNormalizado !== "AGENDADO") {
        return "rojo";
    }

    $fecha = trim(strval($fecha));
    $horaInicio = normalizarHoraPHP($horaInicio);

    if ($fecha === "" || $horaInicio === "") {
        return "verde";
    }

    try {
        $zona = new DateTimeZone("America/Guayaquil");

        $ahora = new DateTime("now", $zona);

        $inicioCita = DateTime::createFromFormat(
            "Y-m-d H:i:s",
            $fecha . " " . $horaInicio,
            $zona
        );

        if (!$inicioCita) {
            return "verde";
        }

        $segundosFaltantes = $inicioCita->getTimestamp() - $ahora->getTimestamp();

        if ($segundosFaltantes <= 0) {
            return "rojo";
        }

        if ($segundosFaltantes <= 7200) {
            return "amarillo";
        }

        return "verde";

    } catch (Exception $e) {
        error_log("Error calculando semáforo: " . $e->getMessage());
        return "verde";
    }
}

function obtenerValoresUnicos($detalles, $campo) {
    $valores = [];

    foreach ($detalles as $detalle) {
        $valor = trim(strval($detalle[$campo] ?? ""));

        if ($valor !== "" && !in_array($valor, $valores, true)) {
            $valores[] = $valor;
        }
    }

    return $valores;
}

function obtenerHoraMinima($detalles, $campo) {
    $horas = [];

    foreach ($detalles as $detalle) {
        $hora = normalizarHoraPHP($detalle[$campo] ?? "");

        if ($hora !== "") {
            $horas[] = $hora;
        }
    }

    if (count($horas) === 0) {
        return "";
    }

    sort($horas);

    return $horas[0];
}

function obtenerHoraMaxima($detalles, $campo) {
    $horas = [];

    foreach ($detalles as $detalle) {
        $hora = normalizarHoraPHP($detalle[$campo] ?? "");

        if ($hora !== "") {
            $horas[] = $hora;
        }
    }

    if (count($horas) === 0) {
        return "";
    }

    rsort($horas);

    return $horas[0];
}

function obtenerEstudiosDetallePorCitas($conexion, $citas) {
    if (!tablaExiste($conexion, "cita_estudios")) {
        return [];
    }

    if (!is_array($citas) || count($citas) === 0) {
        return [];
    }

    $idsCitas = [];

    foreach ($citas as $cita) {
        if (isset($cita["id"])) {
            $idsCitas[] = intval($cita["id"]);
        }
    }

    $idsCitas = array_values(array_unique($idsCitas));

    if (count($idsCitas) === 0) {
        return [];
    }

    $placeholders = implode(",", array_fill(0, count($idsCitas), "?"));

    $sql = "
        SELECT
            ce.cita_id,
            ce.estudio_id AS id,
            e.nombre,
            COALESCE(NULLIF(ce.area, ''), e.area) AS area,
            COALESCE(ce.duracion_min, e.duracion_base_min, 0) AS duracion_min,
            e.bloques_base,
            ce.hora_inicio,
            ce.hora_fin
        FROM cita_estudios ce
        INNER JOIN estudios e ON ce.estudio_id = e.id
        WHERE ce.cita_id IN ($placeholders)
        ORDER BY ce.cita_id ASC, ce.hora_inicio ASC, ce.id ASC
    ";

    $stmt = $conexion->prepare($sql);
    $stmt->execute($idsCitas);

    $filas = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $detallesPorCita = [];

    foreach ($filas as $fila) {
        $citaId = strval($fila["cita_id"]);

        if (!isset($detallesPorCita[$citaId])) {
            $detallesPorCita[$citaId] = [];
        }

        $detallesPorCita[$citaId][] = [
            "id" => intval($fila["id"]),
            "nombre" => $fila["nombre"] ?? "",
            "area" => $fila["area"] ?? "",
            "duracion_min" => intval($fila["duracion_min"] ?? 0),
            "bloques_base" => intval($fila["bloques_base"] ?? 0),
            "hora_inicio" => normalizarHoraPHP($fila["hora_inicio"] ?? ""),
            "hora_fin" => normalizarHoraPHP($fila["hora_fin"] ?? "")
        ];
    }

    return $detallesPorCita;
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

    $sql = "SELECT 
                c.id,
                c.paciente_id,
                c.estudio_id,
                c.fecha,
                c.hora_inicio,
                c.hora_fin,
                c.estado,
                c.estado_semaforo,
                c.recordatorio_enviado,
                c.observaciones,
                $campoTelefonoContacto AS telefono_contacto,

                p.identificacion,
                p.tipo_identificacion,
                p.nombres,
                p.apellidos,
                p.telefono,
                $campoOrigen AS origen_registro,

                e.nombre AS estudio,
                e.area,
                e.duracion_base_min,
                e.bloques_base
            FROM citas c
            INNER JOIN pacientes p ON c.paciente_id = p.identificacion
            INNER JOIN estudios e ON c.estudio_id = e.id
            WHERE c.fecha = :fecha
            ORDER BY c.hora_inicio ASC";

    $stmt = $conexion->prepare($sql);
    $stmt->bindParam(":fecha", $fecha);
    $stmt->execute();

    $citas = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $detallesPorCita = obtenerEstudiosDetallePorCitas($conexion, $citas);

    foreach ($citas as &$cita) {
        $origen = strtoupper(trim($cita["origen_registro"] ?? ""));
        $esTemporal = esIdentificacionTemporalPHP(
            $cita["identificacion"] ?? "",
            $cita["tipo_identificacion"] ?? ""
        );

        if ($origen === "") {
            if ($esTemporal) {
                $origen = "TEMPORAL";
            } else {
                $origen = "LOCAL";
            }
        }

        $cita["origen_registro"] = $origen;
        $cita["paciente_temporal"] = ($origen === "TEMPORAL" || $esTemporal) ? 1 : 0;
        $cita["telefono_paciente"] = $cita["telefono"] ?? "";
        $cita["telefono_uso_whatsapp"] = "";

        if (!empty($cita["telefono"])) {
            $cita["telefono_uso_whatsapp"] = $cita["telefono"];
        } elseif (!empty($cita["telefono_contacto"])) {
            $cita["telefono_uso_whatsapp"] = $cita["telefono_contacto"];
        }

        $citaId = strval($cita["id"]);
        $estudiosDetalle = $detallesPorCita[$citaId] ?? [];

        /*
        |--------------------------------------------------------------------------
        | Fallback para citas antiguas o citas sin detalle en cita_estudios
        |--------------------------------------------------------------------------
        | Si por alguna razón no existe detalle, se usa la información principal
        | de la tabla citas + estudios para no dejar vacío el popup.
        */
        if (count($estudiosDetalle) === 0) {
            $estudiosDetalle[] = [
                "id" => intval($cita["estudio_id"] ?? 0),
                "nombre" => $cita["estudio"] ?? "",
                "area" => $cita["area"] ?? "",
                "duracion_min" => intval($cita["duracion_base_min"] ?? 0),
                "bloques_base" => intval($cita["bloques_base"] ?? 0),
                "hora_inicio" => normalizarHoraPHP($cita["hora_inicio"] ?? ""),
                "hora_fin" => normalizarHoraPHP($cita["hora_fin"] ?? "")
            ];
        }

        /*
        |--------------------------------------------------------------------------
        | Enviar detalle completo para reprogramación
        |--------------------------------------------------------------------------
        | agendamiento.js usa cita.estudios_detalle para reconstruir:
        | - estudiosSeleccionados
        | - horariosPorArea
        | - popup de reprogramación
        */
        $cita["estudios_detalle"] = $estudiosDetalle;

        /*
        |--------------------------------------------------------------------------
        | Resumen visual para la tabla
        |--------------------------------------------------------------------------
        | Si hay varios estudios, se muestran agrupados en la tabla.
        */
        $nombresEstudios = obtenerValoresUnicos($estudiosDetalle, "nombre");
        $areasEstudios = obtenerValoresUnicos($estudiosDetalle, "area");

        if (count($nombresEstudios) > 0) {
            $cita["estudio"] = implode(", ", $nombresEstudios);
        }

        if (count($areasEstudios) > 0) {
            $cita["area"] = implode(", ", $areasEstudios);
        }

        $horaInicioGeneral = obtenerHoraMinima($estudiosDetalle, "hora_inicio");
        $horaFinGeneral = obtenerHoraMaxima($estudiosDetalle, "hora_fin");

        if ($horaInicioGeneral !== "") {
            $cita["hora_inicio"] = $horaInicioGeneral;
        }

        if ($horaFinGeneral !== "") {
            $cita["hora_fin"] = $horaFinGeneral;
        }

        /*
        |--------------------------------------------------------------------------
        | Recalcular semáforo dinámicamente
        |--------------------------------------------------------------------------
        | No se depende únicamente del valor guardado en la base de datos,
        | porque el semáforo cambia con el paso del tiempo.
        */
        $cita["estado_semaforo"] = calcularSemaforoCita(
            $cita["estado"] ?? "",
            $cita["fecha"] ?? "",
            $cita["hora_inicio"] ?? ""
        );
    }

    unset($cita);

    echo json_encode([
        "success" => true,
        "fecha" => $fecha,
        "citas" => $citas
    ], JSON_UNESCAPED_UNICODE);

} catch (PDOException $e) {
    error_log("Error citas_listar_fecha.php: " . $e->getMessage());

    http_response_code(500);

    echo json_encode([
        "success" => false,
        "mensaje" => "Error al listar las citas"
    ], JSON_UNESCAPED_UNICODE);
}
?>