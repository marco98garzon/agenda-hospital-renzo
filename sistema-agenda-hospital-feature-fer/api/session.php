<?php
header("Content-Type: application/json; charset=UTF-8");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");

session_start();

/*
|--------------------------------------------------------------------------
| Tiempo máximo de inactividad
|--------------------------------------------------------------------------
| 3600 segundos = 1 hora
*/
$tiempoMaximoInactividad = 3600;

/*
|--------------------------------------------------------------------------
| Función para cerrar sesión de forma segura
|--------------------------------------------------------------------------
*/
function cerrarSesionPorInactividad()
{
    $_SESSION = [];

    if (ini_get("session.use_cookies")) {
        $params = session_get_cookie_params();

        setcookie(
            session_name(),
            '',
            time() - 42000,
            $params["path"],
            $params["domain"],
            $params["secure"],
            $params["httponly"]
        );
    }

    session_destroy();
}

/*
|--------------------------------------------------------------------------
| Validar si existe una sesión activa
|--------------------------------------------------------------------------
*/
if (!isset($_SESSION["usuario_id"])) {
    echo json_encode([
        "success" => false,
        "codigo" => "sesion_no_activa",
        "mensaje" => "Sesión no activa"
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

/*
|--------------------------------------------------------------------------
| Validar inactividad
|--------------------------------------------------------------------------
| Si existe last_activity, se compara con la hora actual.
| Si supera el tiempo máximo, se destruye la sesión.
*/
if (isset($_SESSION["last_activity"])) {
    $tiempoInactivo = time() - $_SESSION["last_activity"];

    if ($tiempoInactivo > $tiempoMaximoInactividad) {
        cerrarSesionPorInactividad();

        echo json_encode([
            "success" => false,
            "codigo" => "sesion_expirada",
            "mensaje" => "La sesión ha expirado por inactividad. Inicie sesión nuevamente."
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }
}

/*
|--------------------------------------------------------------------------
| Actualizar última actividad
|--------------------------------------------------------------------------
| Si la sesión sigue activa, se actualiza el tiempo de actividad.
*/
$_SESSION["last_activity"] = time();

/*
|--------------------------------------------------------------------------
| Respuesta de sesión activa
|--------------------------------------------------------------------------
*/
echo json_encode([
    "success" => true,
    "codigo" => "sesion_activa",
    "usuario" => [
        "id" => $_SESSION["usuario_id"],
        "cedula" => $_SESSION["cedula"] ?? $_SESSION["usuario_id"],
        "nombre" => $_SESSION["nombre"] ?? "",
        "usuario" => $_SESSION["usuario"] ?? "",
        "rol" => $_SESSION["rol"] ?? ""
    ]
], JSON_UNESCAPED_UNICODE);
?>