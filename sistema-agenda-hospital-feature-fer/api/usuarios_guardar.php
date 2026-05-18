<?php
header("Content-Type: application/json; charset=UTF-8");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");

session_start();

if (!isset($_SESSION["usuario_id"])) {
    responder(false, "Sesión no activa");
}

if (($_SESSION["rol"] ?? "") !== "Admin") {
    responder(false, "No tiene permisos para guardar usuarios");
}

require_once "conexion.php";

$datos = json_decode(file_get_contents("php://input"), true);

if (!is_array($datos)) {
    $datos = [];
}

$cedula = trim($datos["cedula"] ?? "");
$nombres = trim($datos["nombres"] ?? "");
$apellidos = trim($datos["apellidos"] ?? "");
$celular = trim($datos["celular"] ?? "");
$correo = trim($datos["correo"] ?? "");
$usuario = trim($datos["usuario"] ?? "");
$contrasena = trim($datos["contrasena"] ?? "");
$rol = trim($datos["rol"] ?? "");
$activo = intval($datos["activo"] ?? 1);

$rolesPermitidos = ["Admin", "Recepcion", "Caja", "Imagenologia"];

function responder($success, $mensaje, $extra = []) {
    echo json_encode(array_merge([
        "success" => $success,
        "mensaje" => $mensaje
    ], $extra), JSON_UNESCAPED_UNICODE);
    exit;
}

if (!preg_match('/^\d{10}$/', $cedula)) {
    responder(false, "La cédula debe tener 10 dígitos");
}

if ($nombres === "") {
    responder(false, "Debe ingresar los nombres");
}

if ($apellidos === "") {
    responder(false, "Debe ingresar los apellidos");
}

if ($usuario === "") {
    responder(false, "Debe ingresar el nombre de usuario");
}

if (!in_array($rol, $rolesPermitidos)) {
    responder(false, "Rol no válido");
}

if ($correo !== "" && !filter_var($correo, FILTER_VALIDATE_EMAIL)) {
    responder(false, "El correo electrónico no tiene un formato válido");
}

if ($celular !== "" && !preg_match('/^[0-9+\-\s]{7,20}$/', $celular)) {
    responder(false, "El número de celular no tiene un formato válido");
}

try {
    $stmtExiste = $conexion->prepare("
        SELECT cedula
        FROM usuarios
        WHERE cedula = :cedula
        LIMIT 1
    ");

    $stmtExiste->execute([
        ":cedula" => $cedula
    ]);

    $existe = $stmtExiste->fetch(PDO::FETCH_ASSOC);

    $stmtUsuarioRepetido = $conexion->prepare("
        SELECT cedula
        FROM usuarios
        WHERE usuario = :usuario
        AND cedula <> :cedula
        LIMIT 1
    ");

    $stmtUsuarioRepetido->execute([
        ":usuario" => $usuario,
        ":cedula" => $cedula
    ]);

    $usuarioRepetido = $stmtUsuarioRepetido->fetch(PDO::FETCH_ASSOC);

    if ($usuarioRepetido) {
        responder(false, "El nombre de usuario ya está registrado para otra persona");
    }

    if ($existe) {
        if ($contrasena !== "") {
            $hash = password_hash($contrasena, PASSWORD_DEFAULT);

            $sql = "UPDATE usuarios
                    SET nombres = :nombres,
                        apellidos = :apellidos,
                        celular = :celular,
                        correo = :correo,
                        usuario = :usuario,
                        password = :password,
                        rol = :rol,
                        activo = :activo,
                        actualizado_en = NOW()
                    WHERE cedula = :cedula";

            $stmt = $conexion->prepare($sql);

            $stmt->execute([
                ":nombres" => $nombres,
                ":apellidos" => $apellidos,
                ":celular" => $celular,
                ":correo" => $correo,
                ":usuario" => $usuario,
                ":password" => $hash,
                ":rol" => $rol,
                ":activo" => $activo,
                ":cedula" => $cedula
            ]);

        } else {
            $sql = "UPDATE usuarios
                    SET nombres = :nombres,
                        apellidos = :apellidos,
                        celular = :celular,
                        correo = :correo,
                        usuario = :usuario,
                        rol = :rol,
                        activo = :activo,
                        actualizado_en = NOW()
                    WHERE cedula = :cedula";

            $stmt = $conexion->prepare($sql);

            $stmt->execute([
                ":nombres" => $nombres,
                ":apellidos" => $apellidos,
                ":celular" => $celular,
                ":correo" => $correo,
                ":usuario" => $usuario,
                ":rol" => $rol,
                ":activo" => $activo,
                ":cedula" => $cedula
            ]);
        }

        responder(true, "Usuario actualizado correctamente");

    } else {
        if ($contrasena === "") {
            responder(false, "Debe ingresar una contraseña para el nuevo usuario");
        }

        $hash = password_hash($contrasena, PASSWORD_DEFAULT);

        $sql = "INSERT INTO usuarios (
                    cedula,
                    nombres,
                    apellidos,
                    celular,
                    correo,
                    usuario,
                    password,
                    rol,
                    activo
                ) VALUES (
                    :cedula,
                    :nombres,
                    :apellidos,
                    :celular,
                    :correo,
                    :usuario,
                    :password,
                    :rol,
                    :activo
                )";

        $stmt = $conexion->prepare($sql);

        $stmt->execute([
            ":cedula" => $cedula,
            ":nombres" => $nombres,
            ":apellidos" => $apellidos,
            ":celular" => $celular,
            ":correo" => $correo,
            ":usuario" => $usuario,
            ":password" => $hash,
            ":rol" => $rol,
            ":activo" => $activo
        ]);

        responder(true, "Usuario creado correctamente");
    }

} catch (PDOException $e) {
    error_log("Error usuarios_guardar.php: " . $e->getMessage());

    http_response_code(500);

    responder(false, "Error al guardar usuario");
}
?>