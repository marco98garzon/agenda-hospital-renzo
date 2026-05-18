<?php
header("Content-Type: application/json; charset=UTF-8");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");

session_start();

require_once "conexion.php";

$datos = json_decode(file_get_contents("php://input"), true);

if (!is_array($datos)) {
    $datos = $_POST;
}

$usuario = trim($datos["usuario"] ?? "");
$contrasena = trim($datos["contrasena"] ?? ($datos["password"] ?? ""));

if ($usuario === "" || $contrasena === "") {
    echo json_encode([
        "success" => false,
        "mensaje" => "Debe ingresar usuario y contraseña"
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $sql = "SELECT 
                cedula,
                nombres,
                apellidos,
                celular,
                correo,
                usuario,
                password,
                rol,
                activo
            FROM usuarios
            WHERE usuario = :usuario
            LIMIT 1";

    $stmt = $conexion->prepare($sql);
    $stmt->bindParam(":usuario", $usuario);
    $stmt->execute();

    $usuarioDB = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$usuarioDB) {
        echo json_encode([
            "success" => false,
            "mensaje" => "Usuario o contraseña incorrectos"
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if (intval($usuarioDB["activo"]) !== 1) {
        echo json_encode([
            "success" => false,
            "mensaje" => "El usuario está inactivo. Contacte al administrador."
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $hashGuardado = $usuarioDB["password"];
    $passwordCorrecta = false;
    $passwordPlanoLegacy = false;

    if (password_verify($contrasena, $hashGuardado)) {
        $passwordCorrecta = true;
    } elseif (hash_equals($hashGuardado, $contrasena)) {
        $passwordCorrecta = true;
        $passwordPlanoLegacy = true;
    }

    if (!$passwordCorrecta) {
        echo json_encode([
            "success" => false,
            "mensaje" => "Usuario o contraseña incorrectos"
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($passwordPlanoLegacy || password_needs_rehash($hashGuardado, PASSWORD_DEFAULT)) {
        $nuevoHash = password_hash($contrasena, PASSWORD_DEFAULT);

        $stmtUpdate = $conexion->prepare("
            UPDATE usuarios
            SET password = :password
            WHERE cedula = :cedula
        ");

        $stmtUpdate->execute([
            ":password" => $nuevoHash,
            ":cedula" => $usuarioDB["cedula"]
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | Seguridad de sesión
    |--------------------------------------------------------------------------
    | Regenera el ID de sesión al iniciar sesión correctamente.
    | Esto ayuda a prevenir fijación de sesión.
    */
    session_regenerate_id(true);

    $nombreCompleto = trim($usuarioDB["nombres"] . " " . $usuarioDB["apellidos"]);

    $_SESSION["usuario_id"] = $usuarioDB["cedula"];
    $_SESSION["cedula"] = $usuarioDB["cedula"];
    $_SESSION["nombre"] = $nombreCompleto;
    $_SESSION["usuario"] = $usuarioDB["usuario"];
    $_SESSION["rol"] = $usuarioDB["rol"];

    /*
    |--------------------------------------------------------------------------
    | Control de inactividad
    |--------------------------------------------------------------------------
    | Se inicializa la última actividad al momento del login.
    | api/session.php luego validará si pasó más de 1 hora.
    */
    $_SESSION["last_activity"] = time();

    echo json_encode([
        "success" => true,
        "mensaje" => "Inicio de sesión correcto",
        "usuario" => [
            "id" => $usuarioDB["cedula"],
            "cedula" => $usuarioDB["cedula"],
            "nombre" => $nombreCompleto,
            "usuario" => $usuarioDB["usuario"],
            "rol" => $usuarioDB["rol"]
        ]
    ], JSON_UNESCAPED_UNICODE);

} catch (PDOException $e) {
    error_log("Error login.php: " . $e->getMessage());

    http_response_code(500);

    echo json_encode([
        "success" => false,
        "mensaje" => "Error al iniciar sesión"
    ], JSON_UNESCAPED_UNICODE);
}
?>