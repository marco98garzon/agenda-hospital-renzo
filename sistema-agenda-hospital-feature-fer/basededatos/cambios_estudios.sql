USE db_imagenologia;

-- =========================================================
-- RESPALDO PREVIO
-- =========================================================
CREATE TABLE IF NOT EXISTS estudios_backup_huca AS
SELECT * FROM estudios;

-- =========================================================
-- AGREGAR CAMPO PRECIO SI NO EXISTE
-- =========================================================
ALTER TABLE estudios
ADD COLUMN IF NOT EXISTS precio DECIMAL(10,2) NOT NULL DEFAULT 0.00
AFTER bloques_base;

-- =========================================================
-- TABLA TEMPORAL PARA CARGA MASIVA
-- =========================================================
DROP TEMPORARY TABLE IF EXISTS tmp_estudios_huca;

CREATE TEMPORARY TABLE tmp_estudios_huca (
    nombre VARCHAR(255) NOT NULL,
    area VARCHAR(100) NOT NULL,
    duracion_base_min INT NOT NULL,
    bloques_base INT NOT NULL,
    precio DECIMAL(10,2) NOT NULL,
    activo TINYINT(1) NOT NULL DEFAULT 1
);

-- =========================================================
-- ECOGRAFÍAS / ECODOPPLER
-- =========================================================
INSERT INTO tmp_estudios_huca
(nombre, area, duracion_base_min, bloques_base, precio, activo)
VALUES
('ECO DOPPLER ABDOMINAL', 'Ecografía', 40, 2, 60.00, 1),
('ECO DOPPLER AORTA-ILIACA', 'Ecografía', 40, 2, 60.00, 1),
('ECO DOPPLER ARTERIO MIEM INF UNILATERAL', 'Ecografía', 40, 2, 60.00, 1),
('ECO DOPPLER ARTERIO MIEM SUP UNILATERAL', 'Ecografía', 40, 2, 61.20, 1),
('ECO DOPPLER CAROTIDEO', 'Ecografía', 40, 2, 60.00, 1),
('ECO DOPPLER OBSTETRICO', 'Ecografía', 40, 2, 60.00, 1),
('ECO DOPPLER PORTAL', 'Ecografía', 40, 2, 61.20, 1),
('ECO DOPPLER RENAL', 'Ecografía', 40, 2, 61.20, 1),
('ECO DOPPLER VENOSO MIEM INF UNILATERAL', 'Ecografía', 40, 2, 60.00, 1),
('ECO DOPPLER VENOSO MIEM SUP UNILATERAL', 'Ecografía', 40, 2, 61.20, 1),
('ECOGRAFIA ABDOMINAL EMERGENCIA', 'Ecografía', 40, 2, 40.80, 1),
('ECOGRAFIA ABDOMINAL SUPERIOR', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA CADERAS BILATERAL', 'Ecografía', 40, 2, 40.80, 1),
('ECOGRAFIA CADERAS LACTANTE', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA CADERAS UNILATERAL', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA CUELLO', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA DE PARTES BLANDAS', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA DE TOBILLO', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA DOPPLER TESTICULAR', 'Ecografía', 40, 2, 84.05, 1),
('ECOGRAFIA HIGADO - VIAS BILIARES', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA HOMBRO', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA INGUINAL BILATERAL', 'Ecografía', 40, 2, 40.80, 1),
('ECOGRAFIA INGUINAL UNILATERAL', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA MAMA UNI O BILATERAL', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA MUÑECA', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA OBSTETRICO', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA OBSTETRICO 3D', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA PELVICO-RENAL', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA PROSTATA - VEJIGA', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA PROSTATICO-RENAL', 'Ecografía', 40, 2, 40.00, 1),
('ECOGRAFIA RENAL - VESICAL', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA RODILLA', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA SUPERIOR + PRUEBA DE BOYDEN', 'Ecografía', 40, 2, 51.00, 1),
('ECOGRAFIA TESTICULAR', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA TIROIDES', 'Ecografía', 20, 1, 31.00, 1),
('ECOGRAFIA TRANSFONTANELAR', 'Ecografía', 20, 1, 31.62, 1),
('ECOGRAFIA TRANSVAGINAL', 'Ecografía', 20, 1, 31.00, 1);

-- =========================================================
-- RAYOS X
-- =========================================================
INSERT INTO tmp_estudios_huca
(nombre, area, duracion_base_min, bloques_base, precio, activo)
VALUES
('RX ABDOMEN', 'Rayos X', 20, 1, 22.00, 1),
('RX ARTICULACION TEMPORO-MANDIBULAR', 'Rayos X', 20, 1, 22.00, 1),
('RX BRAZO AP Y L', 'Rayos X', 20, 1, 22.00, 1),
('RX CADERAS', 'Rayos X', 20, 1, 22.00, 1),
('RX CADERAS AP AXIAL', 'Rayos X', 20, 1, 22.00, 1),
('RX CEFALICA LATERAL/PERFOLOGRAMA', 'Rayos X', 20, 1, 22.00, 1),
('RX CLAVICULA', 'Rayos X', 20, 1, 22.00, 1),
('RX CODO AP Y L', 'Rayos X', 20, 1, 22.00, 1),
('RX COL CERVICAL AP Y L, OB Y FUN', 'Rayos X', 20, 1, 22.00, 1),
('RX COL CERVICAL AP Y L', 'Rayos X', 20, 1, 22.00, 1),
('RX COLUMNA LUMBAR FUNCIONALES EXT-FLEX', 'Rayos X', 20, 1, 22.00, 1),
('RX COLUMNA DORSAL', 'Rayos X', 20, 1, 22.00, 1),
('RX COLUMNA LUMBAR', 'Rayos X', 20, 1, 22.00, 1),
('RX CRANEO AP L Y T', 'Rayos X', 20, 1, 22.00, 1),
('RX CRANEO AP O L', 'Rayos X', 20, 1, 22.00, 1),
('RX DEDO AP Y L', 'Rayos X', 20, 1, 22.00, 1),
('RX FEMUR AP Y LATERAL', 'Rayos X', 20, 1, 22.00, 1),
('RX HOMBRO AP', 'Rayos X', 20, 1, 22.00, 1),
('RX HOMBRO AP Y AXIAL', 'Rayos X', 20, 1, 22.00, 1),
('RX MANO AP Y L', 'Rayos X', 20, 1, 22.00, 1),
('RX MANO PA, L Y OB', 'Rayos X', 20, 1, 22.00, 1),
('RX MUÑECA AP Y L', 'Rayos X', 20, 1, 22.00, 1),
('RX PELVIS AP Y AXIAL', 'Rayos X', 20, 1, 22.00, 1),
('RX PIE AP Y OB', 'Rayos X', 20, 1, 22.00, 1),
('RX PIE AP Y L', 'Rayos X', 20, 1, 22.00, 1),
('RX PIE AP-L Y OB', 'Rayos X', 20, 1, 22.00, 1),
('RX PIERNA AP Y LAT', 'Rayos X', 20, 1, 22.44, 1),
('RX RODILLA AP, L Y TAN 3POS', 'Rayos X', 20, 1, 22.00, 1),
('RX RODILLA AP Y L', 'Rayos X', 20, 1, 22.00, 1),
('RX SACRO Y COXIGEA AP Y L', 'Rayos X', 20, 1, 22.00, 1),
('RX SPN CALDWELL WATERS Y CAVUM', 'Rayos X', 20, 1, 22.00, 1),
('RX SPN CALDWELL WATERS Y LAT', 'Rayos X', 20, 1, 22.00, 1),
('RX SPN CALDWELL Y WATERS', 'Rayos X', 20, 1, 22.00, 1),
('RX SPN WATERS Y PERFILOGRAMA', 'Rayos X', 20, 1, 22.00, 1),
('RX STANDARS TORAX AP Y L', 'Rayos X', 20, 1, 22.00, 1),
('RX TALON CALCANEO DOS POSICIONES', 'Rayos X', 20, 1, 22.00, 1),
('RX TIBIA Y PERONE AP Y LAT', 'Rayos X', 20, 1, 22.00, 1),
('RX TOBILLO AP, L Y OB', 'Rayos X', 20, 1, 22.00, 1),
('RX TOBILLO AP Y L', 'Rayos X', 20, 1, 22.00, 1);

-- =========================================================
-- TAC / ANGIOTAC / UROTAC
-- =========================================================
INSERT INTO tmp_estudios_huca
(nombre, area, duracion_base_min, bloques_base, precio, activo)
VALUES
('TAC ABDOMEN CONTRASTADA', 'TAC', 40, 2, 107.00, 1),
('TAC ABDOMEN SIMPLE', 'TAC', 20, 1, 64.00, 1),
('TAC COLUMNA CERVICAL SIMPLE', 'TAC', 20, 1, 64.00, 1),
('TAC COLUMNA DORSAL SIMPLE', 'TAC', 20, 1, 64.00, 1),
('TAC COLUMNA LUMBAR SIMPLE', 'TAC', 20, 1, 64.00, 1),
('TAC CRANEO SIMPLE', 'TAC', 20, 1, 64.00, 1),
('TAC CRANEO SIMPLE Y CONTRASTADO', 'TAC', 40, 2, 107.00, 1),
('TAC CUELLO', 'TAC', 20, 1, 64.00, 1),
('TAC DE MUÑECA', 'TAC', 20, 1, 64.00, 1),
('TAC DE RODILLA', 'TAC', 20, 1, 64.00, 1),
('TAC MIEMBRO INFERIOR SIMPLE', 'TAC', 20, 1, 64.00, 1),
('TAC ORBITAS', 'TAC', 20, 1, 64.00, 1),
('TAC ORBITAS CON CONTRASTE', 'TAC', 40, 2, 107.00, 1),
('TAC PELVICO', 'TAC', 20, 1, 64.00, 1),
('TAC PELVICO REGION INGUINAL', 'TAC', 20, 1, 64.00, 1),
('TAC PIERNA CON CONTRASTE', 'TAC', 40, 2, 107.00, 1),
('TAC SENOS PARANASALES', 'TAC', 20, 1, 64.00, 1),
('TAC TORAX CONTRASTADO', 'TAC', 40, 2, 107.00, 1),
('TAC TORAX SIMPLE', 'TAC', 20, 1, 64.00, 1),
('UROTAC SIMPLE', 'TAC', 20, 1, 64.00, 1),
('UROTAC SIMPLE Y CONTRASTADO', 'TAC', 40, 2, 107.00, 1),
('ANGIOTAC ABDOMINAL', 'TAC', 40, 2, 114.00, 1),
('ANGIOTAC AORTA CONTRASTADO', 'TAC', 40, 2, 165.00, 1),
('ANGIOTAC CEREBRAL CONTRASTADA', 'TAC', 40, 2, 125.00, 1),
('ANGIOTAC CUELLO', 'TAC', 40, 2, 114.00, 1),
('ANGIOTAC MIEMBRO SUPERIOR CONTRASTADO', 'TAC', 40, 2, 114.00, 1),
('ANGIOTAC MIEMBROS INFERIORES CONTRASTADO', 'TAC', 40, 2, 124.00, 1),
('ANGIOTAC RENAL', 'TAC', 40, 2, 114.00, 1),
('ANGIOTAC TORACICA', 'TAC', 40, 2, 114.00, 1);

-- =========================================================
-- RESONANCIA MAGNÉTICA
-- =========================================================
INSERT INTO tmp_estudios_huca
(nombre, area, duracion_base_min, bloques_base, precio, activo)
VALUES
('RM ABDOMEN + CONTRASTE', 'Resonancia', 60, 4, 181.00, 1),
('RM ABDOMEN SIMPLE', 'Resonancia', 30, 2, 128.00, 1),
('RM ANTEBRAZO SIMPLE', 'Resonancia', 30, 2, 130.56, 1),
('RM ARTICULACION', 'Resonancia', 30, 2, 128.00, 1),
('RM BRAZO SIMPLE', 'Resonancia', 30, 2, 128.00, 1),
('RM CEREBRO SIMPLE', 'Resonancia', 30, 2, 128.00, 1),
('RM CODO', 'Resonancia', 30, 2, 128.00, 1),
('RM COLUMNA CERVICAL', 'Resonancia', 30, 2, 128.00, 1),
('RM COLUMNA CERVICAL CON CONTRASTE', 'Resonancia', 60, 4, 181.00, 1),
('RM COLUMNA LUMBAR', 'Resonancia', 30, 2, 128.00, 1),
('RM COLUMNA LUMBAR CON CONTRASTE', 'Resonancia', 60, 4, 181.00, 1),
('RM CRANEO', 'Resonancia', 30, 2, 128.00, 1),
('RM CRANEO CON CONTRASTE', 'Resonancia', 60, 4, 181.00, 1),
('RM CUELLO CON CONTRASTE', 'Resonancia', 60, 4, 181.00, 1),
('RM CUELLO SIMPLE', 'Resonancia', 30, 2, 128.00, 1),
('RM DE CARA SIMPLE', 'Resonancia', 30, 2, 128.00, 1),
('RM DORSAL CON CONTRASTE', 'Resonancia', 60, 4, 181.00, 1),
('RM DORSAL SIMPLE', 'Resonancia', 30, 2, 128.00, 1),
('RM FEMUR CON CONTRASTE', 'Resonancia', 60, 4, 184.62, 1),
('RM FEMUR SIMPLE', 'Resonancia', 30, 2, 128.00, 1),
('RM GLUTEO CON CONTRASTE', 'Resonancia', 60, 4, 184.62, 1),
('RM GLUTEO SIMPLE', 'Resonancia', 30, 2, 128.00, 1),
('RM HIPOFISIS', 'Resonancia', 30, 2, 128.00, 1),
('RM HOMBRO', 'Resonancia', 30, 2, 128.00, 1),
('RM MAMAS', 'Resonancia', 30, 2, 128.00, 1),
('RM MANO SIMPLE', 'Resonancia', 30, 2, 128.00, 1),
('RM MUÑECA', 'Resonancia', 30, 2, 128.00, 1),
('RM MUÑECA CONTRASTADA', 'Resonancia', 60, 4, 184.62, 1),
('RM MUSLO SIMPLE', 'Resonancia', 30, 2, 128.00, 1),
('RM OIDOS SIMPLE', 'Resonancia', 30, 2, 128.00, 1),
('RM ORBITAS', 'Resonancia', 30, 2, 128.00, 1),
('RM PARILLA COSTAL', 'Resonancia', 30, 2, 128.00, 1),
('RM PELVIS CON CONTRASTE', 'Resonancia', 60, 4, 184.62, 1),
('RM PELVIS SIMPLE', 'Resonancia', 30, 2, 128.00, 1),
('RM PIE SIMPLE', 'Resonancia', 30, 2, 128.00, 1),
('RM PIERNA CON CONTRASTE', 'Resonancia', 60, 4, 184.62, 1),
('RM PIERNA SIMPLE', 'Resonancia', 30, 2, 128.00, 1),
('RM PLEXO BRAQUIAL', 'Resonancia', 30, 2, 128.00, 1),
('RM PROSTATA CON CONTRASTE', 'Resonancia', 60, 4, 184.62, 1),
('RM PROSTATA SIMPLE', 'Resonancia', 30, 2, 128.00, 1),
('RM RODILLA', 'Resonancia', 30, 2, 128.00, 1),
('RM TOBILLO', 'Resonancia', 30, 2, 128.00, 1),
('RM TORAX CON CONTRASTE', 'Resonancia', 60, 4, 181.00, 1),
('RM TORAX SIMPLE', 'Resonancia', 30, 2, 128.00, 1),
('RM UTERO SIMPLE', 'Resonancia', 30, 2, 128.00, 1);

-- =========================================================
-- DENSITOMETRÍA
-- =========================================================
INSERT INTO tmp_estudios_huca
(nombre, area, duracion_base_min, bloques_base, precio, activo)
VALUES
('DENSITOMETRIA', 'Densitometría', 20, 1, 35.00, 1);

-- =========================================================
-- ACTUALIZAR ESTUDIOS EXISTENTES SI YA ESTÁN REGISTRADOS
-- Coincidencia por nombre exacto, sin distinguir mayúsculas/minúsculas.
-- =========================================================
UPDATE estudios e
INNER JOIN tmp_estudios_huca t
    ON UPPER(TRIM(e.nombre)) = UPPER(TRIM(t.nombre))
SET
    e.area = t.area,
    e.duracion_base_min = t.duracion_base_min,
    e.bloques_base = t.bloques_base,
    e.precio = t.precio,
    e.activo = t.activo;

-- =========================================================
-- INSERTAR ESTUDIOS NUEVOS SIN DUPLICAR
-- =========================================================
INSERT INTO estudios
(nombre, area, duracion_base_min, bloques_base, precio, activo)
SELECT
    t.nombre,
    t.area,
    t.duracion_base_min,
    t.bloques_base,
    t.precio,
    t.activo
FROM tmp_estudios_huca t
WHERE NOT EXISTS (
    SELECT 1
    FROM estudios e
    WHERE UPPER(TRIM(e.nombre)) = UPPER(TRIM(t.nombre))
);

-- =========================================================
-- CONSULTAS DE VERIFICACIÓN
-- =========================================================

-- Total por área
SELECT 
    area,
    COUNT(*) AS total_estudios,
    MIN(precio) AS precio_minimo,
    MAX(precio) AS precio_maximo
FROM estudios
GROUP BY area
ORDER BY area;

-- Últimos estudios cargados
SELECT 
    id,
    nombre,
    area,
    duracion_base_min,
    bloques_base,
    precio,
    activo
FROM estudios
ORDER BY id DESC
LIMIT 30;