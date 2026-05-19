# Sistema de Agendamiento - Imagenología

## Alcance de trabajo
Solo se trabaja en el módulo de agendamiento. No tocar ni modificar:
- `pages/dashboard.html` y `js/dashboard.js`
- `pages/pacientes.html` y `js/pacientes.js`
- `pages/estudios.html` y `js/estudios.js`
- `pages/usuarios.html` y `js/usuarios.js`
- `api/pacientes_guardar.php`, `api/pacientes_buscar.php`, `api/pacientes_eliminar.php`
- `api/estudios_guardar.php`, `api/estudios_listar.php`, `api/estudios_eliminar.php`, `api/estudios_cambiar_estado.php`
- `api/usuarios_*.php`
- `api/login.php`, `api/logout.php`, `api/session.php`

---

## Stack técnico
- **Backend:** PHP puro sin frameworks, PDO para base de datos
- **Frontend:** JavaScript vanilla, sin bundlers ni frameworks
- **Base de datos:** MySQL, host 127.0.0.1, puerto 3307, base: `db_imagenologia`
- **Zona horaria:** America/Guayaquil (UTC-5), configurada en cada archivo PHP
- **Sin dependencias externas:** no instalar librerías, no usar composer, no usar npm

---

## Archivos del módulo de agendamiento

### Backend (API)
| Archivo | Responsabilidad |
|---|---|
| `api/conexion.php` | Conexión PDO a la base de datos |
| `api/citas_crear.php` | Crear nueva cita con múltiples estudios por área |
| `api/citas_reprogramar.php` | Cambiar fecha/hora/estudios de una cita existente |
| `api/citas_cancelar.php` | Cancelar cita (estado → Cancelado) |
| `api/citas_actualizar_datos.php` | Editar nombre, teléfono y observaciones de una cita |
| `api/citas_listar_fecha.php` | Listar todas las citas de una fecha con detalle de estudios |
| `api/horarios_disponibles.php` | Consultar slots libres por área, fecha y duración |
| `api/citas_validar_disponibilidad.php` | Validar si un horario específico está libre |

### Frontend
| Archivo | Responsabilidad |
|---|---|
| `pages/agendamiento.html` | HTML del módulo completo con modales |
| `js/agendamiento.js` | Toda la lógica del módulo (v81+) |
| `css/agendamiento.css` | Estilos del módulo |

---

## Base de datos — tablas relevantes

### `citas`
Cita principal. Guarda el rango general de hora.
- `id`, `paciente_id` (FK → pacientes.identificacion)
- `estudio_id` (FK → estudios.id) — solo el primer estudio del bloque
- `fecha`, `hora_inicio`, `hora_fin`
- `estado`: `Agendado` | `En sala de espera` | `Finalizado` | `Cancelado`
- `estado_semaforo`: `verde` | `amarillo` | `rojo` — calculado dinámicamente, no guardar
- `telefono_contacto` — teléfono operativo de la cita (puede diferir del paciente)
- `observaciones`, `creado_por`

### `cita_estudios`
Detalle de cada estudio dentro de una cita. Una cita puede tener varios.
- `cita_id` (FK → citas.id, ON DELETE CASCADE)
- `estudio_id`, `duracion_min`, `area`
- `hora_inicio`, `hora_fin` — horario específico del estudio dentro de la cita

### `pacientes`
- `identificacion` (PK), `tipo_identificacion`, `nombres`, `apellidos`, `telefono`
- `origen_registro`: `LOCAL` | `ORACLE` | `TEMPORAL`

### `estudios`
- `id`, `nombre`, `area`, `duracion_base_min`, `bloques_base`, `activo`
- `area` válidas: `Rayos X` | `TAC` | `Resonancia` | `Ecografia` | `Mamografia` | `Arco en C` | `Otro`

### `bloqueos`
Bloqueos administrativos de áreas. Se consultan al validar disponibilidad.

---

## Reglas de negocio críticas

### Roles y permisos
- **Admin:** puede hacer todo — crear, editar, reprogramar, cancelar, modificar pacientes locales
- **Recepcion:** solo puede operar sobre citas futuras que aún no han iniciado
  - No puede editar, reprogramar ni cancelar citas pasadas o ya iniciadas hoy
  - No puede agendar en fechas pasadas
  - No puede agendar horarios ya pasados del día actual
  - No puede modificar datos de pacientes con identificación registrada (LOCAL)

### Tipos de paciente
- **LOCAL:** paciente con cédula/pasaporte registrado en la BD local. Recepción no puede editar sus datos.
- **ORACLE:** paciente proveniente de base externa. Nadie puede modificar sus datos. Solo se puede guardar `telefono_contacto` en la cita si no tiene teléfono oficial.
- **TEMPORAL:** paciente sin identificación oficial (ID empieza con `9` + 9 dígitos, o es `0000000000`). Recepción y Admin pueden corregir nombre y teléfono.

### Lógica de horarios
- Los horarios se validan por **área**, no por equipo ni por doctor
- Un área solo puede tener una cita activa por franja horaria
- Si hay varios estudios en la misma área, se encadenan secuencialmente desde la hora de inicio del bloque
- Si hay estudios en áreas distintas, cada área tiene su propio bloque de horario independiente
- El cruce se verifica tanto en `cita_estudios` (citas nuevas) como en `citas` legacy (citas antiguas sin detalle)
- También se verifica que el mismo paciente no tenga dos estudios cruzados en el mismo horario

### Semáforo (calculado siempre en tiempo real, nunca guardar)
- `rojo`: cita cancelada, ya iniciada o ya pasada
- `amarillo`: inicia en 2 horas o menos
- `verde`: inicia en más de 2 horas

---

## Comportamiento esperado antes de modificar código

1. **Leer primero** el archivo completo antes de editar
2. **Verificar** que la función `tablaTieneColumna()` está siendo usada si se accede a columnas que pueden no existir (`origen_registro`, `telefono_contacto`)
3. **No asumir** que `cita_estudios` siempre tiene datos — siempre hay fallback a `citas` legacy
4. **Respetar** la zona horaria America/Guayaquil en toda lógica de fecha/hora
5. **No agregar** columnas a la BD sin antes verificar con `tablaTieneColumna()` o `tablaExiste()`
6. **Validar sintaxis** después de editar PHP: `php -l archivo.php`

---

## Patrones de código establecidos — respetar siempre

### PHP
```php
// Respuesta estándar de API
function responder($success, $mensaje, $extra = []) {
    echo json_encode(array_merge([
        "success" => $success,
        "mensaje" => $mensaje
    ], $extra), JSON_UNESCAPED_UNICODE);
    exit;
}

// Siempre usar transacciones para operaciones que modifican varias tablas
$conexion->beginTransaction();
// ... operaciones ...
$conexion->commit();
// En catch: $conexion->rollBack();
```

### JavaScript
```javascript
// Escapar siempre antes de insertar en el DOM
function escaparHTML(texto) {
    return String(texto ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

// Conversión de horas — usar las funciones existentes
horaAMinutos("08:30")   // → 510
minutosAHora(510)       // → "08:30"
```

---

## Lo que NO se debe hacer

- ❌ No modificar `api/conexion.php`
- ❌ No cambiar el puerto de la BD (3307) ni el nombre de la base (`db_imagenologia`)
- ❌ No agregar frameworks CSS (Bootstrap, Tailwind) — el sistema usa CSS propio
- ❌ No usar `fetch` con `credentials: "include"` — las sesiones PHP ya funcionan con cookies
- ❌ No duplicar funciones de utilidad que ya existen en `agendamiento.js`
- ❌ No guardar el semáforo calculado — siempre se recalcula en `citas_listar_fecha.php`
- ❌ No modificar la lógica de identificaciones temporales sin revisar `esIdentificacionTemporal()` en ambos lados (PHP y JS)
- ❌ No tocar los módulos fuera del alcance listados al inicio

---

## Flujo de trabajo en esta sesión

Para cambios complejos (múltiples archivos, lógica de negocio):
1. Leer los archivos afectados primero
2. Proponer un plan antes de modificar
3. Esperar aprobación del plan
4. Ejecutar
5. Validar sintaxis PHP con `php -l`
6. Describir qué se cambió y por qué

Para cambios simples (un archivo, lógica clara):
1. Modificar directamente
2. Validar sintaxis
3. Describir brevemente el cambio
