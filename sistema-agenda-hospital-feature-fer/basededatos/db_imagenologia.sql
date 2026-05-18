CREATE DATABASE IF NOT EXISTS db_imagenologia
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE db_imagenologia;

-- =========================================================
-- TABLA: USUARIOS
-- =========================================================
CREATE TABLE IF NOT EXISTS usuarios (
    cedula VARCHAR(10) PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    usuario VARCHAR(50) NOT NULL UNIQUE,
    correo VARCHAR(120) UNIQUE,
    celular VARCHAR(20),
    password_hash VARCHAR(255) NOT NULL,
    rol ENUM('Admin', 'Recepcion', 'Caja', 'Imagenologia') NOT NULL,
    activo TINYINT(1) DEFAULT 1,
    creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- =========================================================
-- TABLA: PACIENTES
-- LOCAL: paciente registrado en la base local
-- ORACLE: paciente proveniente de base externa
-- TEMPORAL: paciente externo/sin identificación oficial
-- =========================================================
CREATE TABLE IF NOT EXISTS pacientes (
    identificacion VARCHAR(20) PRIMARY KEY,
    tipo_identificacion ENUM('Cedula', 'Pasaporte', 'TEMPORAL') DEFAULT 'Cedula',
    nombres VARCHAR(100) NOT NULL,
    apellidos VARCHAR(100) NOT NULL,
    telefono VARCHAR(20),
    fecha_nacimiento DATE,
    observaciones TEXT,
    origen_registro ENUM('LOCAL', 'ORACLE', 'TEMPORAL') DEFAULT 'LOCAL',
    creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_pacientes_origen (origen_registro),
    INDEX idx_pacientes_nombres (nombres, apellidos)
);

-- =========================================================
-- TABLA: ESTUDIOS
-- =========================================================
CREATE TABLE IF NOT EXISTS estudios (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    area ENUM(
        'Rayos X',
        'TAC',
        'Resonancia',
        'Ecografia',
        'Mamografia',
        'Arco en C',
        'Otro'
    ) NOT NULL,
    duracion_base_min INT NOT NULL,
    bloques_base INT DEFAULT 1,
    activo TINYINT(1) DEFAULT 1,
    creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_estudios_area (area),
    INDEX idx_estudios_activo (activo)
);

-- =========================================================
-- TABLA: CITAS
-- Cita principal. Guarda el rango general de la cita.
-- Los estudios específicos se guardan en cita_estudios.
-- =========================================================
CREATE TABLE IF NOT EXISTS citas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    paciente_id VARCHAR(20) NOT NULL,
    estudio_id INT NOT NULL,
    fecha DATE NOT NULL,
    hora_inicio TIME NOT NULL,
    hora_fin TIME NOT NULL,
    bloques INT DEFAULT 1,
    duracion_min INT NOT NULL,
    override_manual TINYINT(1) DEFAULT 0,
    motivo_override TEXT,
    prioridad ENUM('Normal', 'Emergencia', 'Piso', 'Sobregendado') DEFAULT 'Normal',
    estado ENUM('Agendado', 'En sala de espera', 'Finalizado', 'Cancelado') DEFAULT 'Agendado',
    estado_semaforo ENUM('verde', 'amarillo', 'rojo') DEFAULT 'verde',
    recordatorio_enviado TINYINT(1) DEFAULT 0,
    telefono_contacto VARCHAR(20),
    observaciones TEXT,
    creado_por VARCHAR(10) NULL,
    creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_citas_fecha (fecha),
    INDEX idx_citas_paciente (paciente_id),
    INDEX idx_citas_estudio (estudio_id),
    INDEX idx_citas_estado (estado),
    INDEX idx_citas_horario (fecha, hora_inicio, hora_fin),
    INDEX idx_citas_creado_por (creado_por),

    CONSTRAINT fk_citas_paciente
        FOREIGN KEY (paciente_id) REFERENCES pacientes(identificacion)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_citas_estudio
        FOREIGN KEY (estudio_id) REFERENCES estudios(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_citas_creado_por_usuario
        FOREIGN KEY (creado_por) REFERENCES usuarios(cedula)
        ON UPDATE CASCADE
        ON DELETE SET NULL
);

-- =========================================================
-- TABLA: CITA_ESTUDIOS
-- Detalle de estudios dentro de una misma cita.
-- Permite varios estudios por paciente, por área y con horarios independientes.
-- =========================================================
CREATE TABLE IF NOT EXISTS cita_estudios (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cita_id INT NOT NULL,
    estudio_id INT NOT NULL,
    duracion_min INT NOT NULL,
    area VARCHAR(100) NOT NULL,
    hora_inicio TIME NULL,
    hora_fin TIME NULL,
    creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_cita_estudios_cita (cita_id),
    INDEX idx_cita_estudios_estudio (estudio_id),
    INDEX idx_cita_estudios_area (area),
    INDEX idx_cita_estudios_horario (area, hora_inicio, hora_fin),

    CONSTRAINT fk_cita_estudios_cita
        FOREIGN KEY (cita_id) REFERENCES citas(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,

    CONSTRAINT fk_cita_estudios_estudio
        FOREIGN KEY (estudio_id) REFERENCES estudios(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- =========================================================
-- TABLA: BLOQUEOS
-- Permite bloquear áreas/equipos por mantenimiento, reserva médica u otros motivos.
-- =========================================================
CREATE TABLE IF NOT EXISTS bloqueos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    area ENUM(
        'Rayos X',
        'TAC',
        'Resonancia',
        'Ecografia',
        'Mamografia',
        'Arco en C',
        'General'
    ) NOT NULL,
    equipo VARCHAR(100),
    fecha DATE NOT NULL,
    hora_inicio TIME NOT NULL,
    hora_fin TIME NOT NULL,
    tipo ENUM(
        'Mantenimiento',
        'Conferencia medica',
        'Reserva medica',
        'Arco en C quirofano',
        'Otro'
    ) NOT NULL,
    motivo TEXT,
    creado_por VARCHAR(10) NULL,
    creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_bloqueos_fecha (fecha),
    INDEX idx_bloqueos_area (area),
    INDEX idx_bloqueos_horario (fecha, hora_inicio, hora_fin),
    INDEX idx_bloqueos_creado_por (creado_por),

    CONSTRAINT fk_bloqueos_creado_por_usuario
        FOREIGN KEY (creado_por) REFERENCES usuarios(cedula)
        ON UPDATE CASCADE
        ON DELETE SET NULL
);

-- =========================================================
-- USUARIO ADMINISTRADOR INICIAL
-- Usuario: admin
-- Contraseña: admin123
-- =========================================================
INSERT IGNORE INTO usuarios 
(cedula, nombre, usuario, correo, celular, password_hash, rol, activo)
VALUES
(
    '0100000000',
    'Administrador RIS',
    'admin',
    'admin@hospital.local',
    '0999999999',
    '$2y$12$flEbVhLsXDKVg.fiejjddOXDHwZuQDxdPGs6BPcCesUcj8HqRZhG.',
    'Admin',
    1
);

-- =========================================================
-- CATÁLOGO INICIAL DE ESTUDIOS
-- =========================================================
INSERT IGNORE INTO estudios 
(id, nombre, area, duracion_base_min, bloques_base, activo)
VALUES
(1, 'Radiografía simple', 'Rayos X', 15, 1, 1),
(2, 'Radiografía doble placa', 'Rayos X', 30, 2, 1),
(3, 'Radiografía de mano', 'Rayos X', 30, 2, 1),
(4, 'Radiografía de tobillo', 'Rayos X', 30, 2, 1),
(5, 'Radiografía de fémur', 'Rayos X', 30, 2, 1),
(6, 'Tomografía simple', 'TAC', 20, 1, 1),
(7, 'Tomografía con contraste', 'TAC', 40, 2, 1),
(8, 'Resonancia magnética simple', 'Resonancia', 60, 4, 1),
(9, 'Resonancia con contraste', 'Resonancia', 90, 5, 1),
(10, 'Ecografía general', 'Ecografia', 20, 1, 1),
(11, 'Ecografía abdominal', 'Ecografia', 20, 1, 1),
(12, 'Mamografía', 'Mamografia', 20, 1, 1),
(13, 'Procedimiento con Arco en C', 'Arco en C', 60, 4, 1);