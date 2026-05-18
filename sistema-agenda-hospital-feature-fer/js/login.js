console.log("login.js v8 cargado");

document.addEventListener("DOMContentLoaded", function () {
    const formLogin = obtenerFormularioLogin();
    const btnLogin = obtenerBotonLogin();
    const inputUsuario = obtenerInputUsuario();
    const inputContrasena = obtenerInputContrasena();

    console.log("Formulario login:", formLogin);
    console.log("Input usuario:", inputUsuario);
    console.log("Input contraseña:", inputContrasena);
    console.log("Botón login:", btnLogin);

    if (formLogin) {
        formLogin.addEventListener("submit", iniciarSesion);
    }

    if (btnLogin) {
        btnLogin.addEventListener("click", iniciarSesion);
    }

    if (inputUsuario) {
        inputUsuario.focus();

        inputUsuario.addEventListener("keydown", function (e) {
            if (e.key === "Enter") {
                e.preventDefault();

                if (inputContrasena) {
                    inputContrasena.focus();
                }
            }
        });
    }

    if (inputContrasena) {
        inputContrasena.addEventListener("keydown", function (e) {
            if (e.key === "Enter") {
                e.preventDefault();
                iniciarSesion(e);
            }
        });
    }
});

function obtenerFormularioLogin() {
    return (
        document.getElementById("formLogin") ||
        document.getElementById("loginForm") ||
        document.querySelector("form")
    );
}

function obtenerBotonLogin() {
    return (
        document.getElementById("btnLogin") ||
        document.getElementById("btnIngresar") ||
        document.querySelector("button[type='submit']") ||
        document.querySelector("button")
    );
}

function obtenerInputUsuario() {
    return (
        document.getElementById("usuario") ||
        document.getElementById("username") ||
        document.getElementById("usuarioLogin") ||
        document.querySelector("input[name='usuario']") ||
        document.querySelector("input[name='username']") ||
        document.querySelector("input[type='text']")
    );
}

function obtenerInputContrasena() {
    return (
        document.getElementById("contrasena") ||
        document.getElementById("password") ||
        document.getElementById("clave") ||
        document.getElementById("passwordLogin") ||
        document.querySelector("input[name='contrasena']") ||
        document.querySelector("input[name='password']") ||
        document.querySelector("input[type='password']")
    );
}

async function iniciarSesion(e) {
    if (e) {
        e.preventDefault();
    }

    console.log("Ejecutando iniciarSesion()");

    const usuarioInput = obtenerInputUsuario();
    const contrasenaInput = obtenerInputContrasena();
    const btnLogin = obtenerBotonLogin();

    if (!usuarioInput || !contrasenaInput) {
        alert("No se encontraron los campos usuario o contraseña. Revise los ID del index.html.");
        return;
    }

    const usuario = usuarioInput.value.trim();
    const contrasena = contrasenaInput.value.trim();

    if (usuario === "" || contrasena === "") {
        mostrarMensajeLogin("Ingrese usuario y contraseña.", "error");
        return;
    }

    if (btnLogin) {
        btnLogin.disabled = true;
        btnLogin.textContent = "Ingresando...";
    }

    mostrarMensajeLogin("Validando credenciales...", "");

    try {
        const respuesta = await fetch("api/login.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            cache: "no-store",
            body: JSON.stringify({
                usuario: usuario,
                contrasena: contrasena
            })
        });

        const resultado = await respuesta.json();

        console.log("Respuesta completa del login:", resultado);

        if (!resultado.success) {
            mostrarMensajeLogin(resultado.mensaje || "Usuario o contraseña incorrectos.", "error");
            restaurarBotonLogin();
            return;
        }

        const rol = String(resultado.usuario?.rol || "").trim();

        console.log("Rol detectado:", rol);

        mostrarMensajeLogin("Inicio de sesión correcto. Redirigiendo...", "correcto");

        setTimeout(function () {
            if (rol === "Recepcion") {
                console.log("Redirigiendo a agendamiento...");
                window.location.href = "pages/agendamiento.html?v=8";
            } else {
                console.log("Redirigiendo a dashboard...");
                window.location.href = "pages/dashboard.html?v=8";
            }
        }, 300);

    } catch (error) {
        console.error("Error al iniciar sesión:", error);
        mostrarMensajeLogin("Error de conexión al iniciar sesión.", "error");
        restaurarBotonLogin();
    }
}

function restaurarBotonLogin() {
    const btnLogin = obtenerBotonLogin();

    if (btnLogin) {
        btnLogin.disabled = false;
        btnLogin.textContent = "Ingresar al Sistema";
    }
}

function mostrarMensajeLogin(texto, tipo) {
    const mensajeLogin =
        document.getElementById("mensajeLogin") ||
        document.getElementById("mensaje") ||
        document.querySelector(".mensaje");

    if (!mensajeLogin) {
        return;
    }

    mensajeLogin.textContent = texto || "";

    if (tipo === "error") {
        mensajeLogin.className = "mensaje error";
    } else if (tipo === "correcto") {
        mensajeLogin.className = "mensaje correcto";
    } else {
        mensajeLogin.className = "mensaje";
    }
}