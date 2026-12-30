# API de plataforma — contrato

La implementa **stack-line-services** bajo `/api/platform/*`. Esta consola es
su único cliente: cualquier cambio aquí se refleja en los dos lados.

Estado del backend: **operadores, empresas, planes/módulos, certificadores FEL,
diseños de factura, IA global (proveedores, modelos, identidad de Tino, tipos de agente) y agentes
de cada empresa implementados**. Uso y costos está definido pero sin implementar; la
consola lo tiene apagado (`src/lib/features.js`).
`usage.aiMessagesThisMonth` llega `null` y el límite de mensajes de IA aún no
se aplica.

## Reglas generales

- JSON en ambos sentidos. Fechas en ISO-8601 (`2026-10-15T04:21:00Z`).
- Autenticación: `Authorization: Bearer <token>` en todo salvo el login.
- El token de operador lleva el atributo `kind=platform` y no lleva `companyId`.
  Un token de empresa (`/api/auth`) o de servicio **no** sirve aquí, y uno de
  operador no sirve en `/api/*` de la app: `403` con `code: WRONG_AUDIENCE`
  (`PlatformAudienceFilter` en stack-line-services).
- Errores: código HTTP + `{ "message": "texto para mostrar", "code": "CODIGO" }`.
  - `400` validación (`code`: `VALIDATION`, con `fields: { campo: "mensaje" }`)
  - `401` sin sesión o token vencido → el front vuelve al login
  - `403` el rol del operador no permite la acción
  - `404` no existe
  - `409` conflicto (`CODE_TAKEN`, `NIT_TAKEN`, `INVALID_TRANSITION`)

## Operadores

Roles: `owner` (todo), `support` (ver y cambiar estado, no crear),
`viewer` (solo lectura).

### `POST /api/platform/auth/login`
```json
{ "email": "operador@stackline.gt", "password": "…" }
```
→ `200`
```json
{ "token": "…", "operator": { "id": 1, "name": "Fernando Escobar", "email": "…", "role": "owner" } }
```
`401` con `code: BAD_CREDENTIALS` si no coincide, si la cuenta está
deshabilitada o bloqueada. El correo se compara sin mayúsculas ni espacios.
Tras 5 contraseñas malas seguidas la cuenta se bloquea 15 minutos. El token
dura `erp.platform.token-expiration` (8 h por defecto).

El primer `owner` se crea al arrancar si no hay operadores, con
`PLATFORM_OWNER_EMAIL`, `PLATFORM_OWNER_NAME` y `PLATFORM_OWNER_PASSWORD`
(12 caracteres o más fuera de `dev`). En `dev` el valor por defecto es el
mismo de la API simulada.

### `GET /api/platform/auth/me`
→ `200` el mismo objeto `operator`, releído de la base: si el operador fue
deshabilitado, `401` aunque el token no haya vencido.

## Empresas

Estados y transiciones permitidas:

| Desde | Hacia |
|---|---|
| `trial` | `active`, `suspended`, `cancelled` |
| `active` | `suspended`, `cancelled` |
| `suspended` | `active`, `cancelled` |
| `cancelled` | — (final) |

`suspended` y `cancelled` bloquean el login de la empresa en la app, cortan
las sesiones abiertas (401 en el siguiente request, con un caché de 30 s por
nodo que se limpia al cambiar el estado) y apagan su agente (el ERP le niega el
token de servicio). `cancelled` no borra datos.

### `GET /api/platform/companies?q=&status=&plan=`
`q` busca en nombre, código y NIT. `status` filtra por estado. `plan` filtra
por código de plan.
→ `200`
```json
{
  "items": [{
    "id": 12, "code": "MADERAVIVA", "name": "Madera Viva", "nit": "1234567-8",
    "status": "active", "plan": { "id": 2, "code": "comercial", "name": "Comercial" },
    "usersCount": 6, "branchesCount": 2,
    "createdAt": "…", "lastActivityAt": "…"
  }],
  "total": 1,
  "counts": { "trial": 1, "active": 4, "suspended": 0, "cancelled": 0 }
}
```
`counts` son los totales por estado sin aplicar `status` (para los chips).

### `GET /api/platform/companies/check-code?code=XYZ`
→ `200 { "available": true }`. El código se normaliza a mayúsculas,
letras, números y guiones; 3 a 20 caracteres.

### `GET /api/platform/companies/{id}`
→ `200`
```json
{
  "id": 12, "code": "MADERAVIVA", "name": "Madera Viva", "nit": "1234567-8",
  "status": "active", "plan": { "id": 2, "code": "comercial", "name": "Comercial" }, "baseCurrency": "GTQ",
  "createdAt": "…", "lastActivityAt": "…",
  "establishments": [{ "id": 3, "satCode": 1, "commercialName": "Madera Viva", "address": "…", "phone": "…",
                      "postalCode": "01010", "municipality": "Guatemala", "department": "Guatemala" }],
  "branches": [{ "id": 5, "name": "Central", "address": "…", "establishmentId": 3, "status": "active" }],
  "admins": [{ "id": 40, "name": "Ana López", "email": "…", "status": "active", "lastSeenAt": "…" }],
  "statusHistory": [{ "status": "active", "reason": "Alta", "by": "Fernando Escobar", "at": "…" }]
}
```
Un admin con `status: "invited"` todavía no activó su cuenta.

### `POST /api/platform/companies` (solo `owner`)
Aprovisiona todo en una transacción: empresa, establishment, sucursal, roles
base, usuario administrador (invitado), ajustes por defecto y secuencias.
```json
{
  "company":       { "code": "MADERAVIVA", "name": "Madera Viva", "nit": "1234567-8", "baseCurrency": "GTQ", "status": "trial", "planId": 2 },
  "establishment": { "satCode": 1, "commercialName": "Madera Viva", "address": "…", "phone": "…" },
  "branch":        { "name": "Central", "address": "…" },
  "admin":         { "name": "Ana López", "email": "ana@maderaviva.gt" }
}
```
`company.status` solo admite `trial` o `active`. `company.planId` es obligatorio y
debe ser un plan activo.
→ `201` el detalle de la empresa más
```json
{ "invitation": { "email": "ana@maderaviva.gt", "url": "https://…/activar?t=…", "expiresAt": "…" } }
```
La URL de activación se muestra **una sola vez**: la consola la ofrece para
copiar. Con ella el admin define su contraseña. Vence en 72 h; la base guarda
solo el SHA-256 del token. La base es `PLATFORM_ACTIVATION_URL`
(p. ej. `https://<app>/activar`).

El admin queda `invited` (sin contraseña, no puede iniciar sesión) hasta que
activa. Lo hace en la app (maya-ui, `/activar?t=…`), sin sesión:

- `GET /api/auth/activation?t=…` → `{ kind, name, email, companyName, companyCode }`.
  `kind` es `activation`; con `reset` es el enlace para recuperar la contraseña,
  que la app pide en el login o genera en Usuarios (la consola no lo usa).
- `POST /api/auth/activation` `{ token, password }` → lo mismo; deja al usuario
  `active`. Contraseña: 8+ caracteres con letras y números (`400 VALIDATION`).
- Enlace inexistente, vencido, usado o reemplazado → `410 INVITATION_INVALID`
  (un solo mensaje para todos). Empresa suspendida → `410 COMPANY_DISABLED`.

### `PATCH /api/platform/companies/{id}` (solo `owner`)
Cualquier subconjunto de `{ name, nit, baseCurrency }`. El código no cambia.
→ `200` el detalle actualizado.

### `POST /api/platform/companies/{id}/establishments` (solo `owner`)
### `PUT /api/platform/companies/{id}/establishments/{establishmentId}` (solo `owner`)
Los locales de la empresa ante la SAT, como están en su RTU.
```json
{ "satCode": 2, "commercialName": "Madera Viva Zona 10", "address": "…", "postalCode": "01010",
  "municipality": "Guatemala", "department": "Guatemala", "phone": "…" }
```
→ `201` / `200` el establecimiento guardado, con la forma del detalle. El `PUT`
lo manda completo. Todo es obligatorio salvo `phone`: con esos datos sale la
factura (`400 VALIDATION` por campo). `satCode`: de 1 a 9999, uno por empresa
(`409 SAT_CODE_TAKEN` en `satCode`). `postalCode`: cinco dígitos.

En producción cada sucursal certifica con el suyo; la que no tenga, con el de su
certificador (`GET …/fel`, `issuer`). En pruebas todas usan ese último. Cuál le
toca a cada sucursal se elige en el ERP, en Mantenimientos → Administración. Cambiarlo
no toca las facturas ya emitidas.

### `POST /api/platform/companies/{id}/status` (`owner`, `support`)
```json
{ "status": "suspended", "reason": "Falta de pago" }
```
`reason` obligatorio para `suspended` y `cancelled`.
→ `200` el detalle actualizado. `409 INVALID_TRANSITION` si no se permite.

### `POST /api/platform/companies/{id}/admins/{userId}/invitation` (solo `owner`)
Genera una nueva URL de activación (invalida la anterior). Solo para admins
`invited`.
→ `200 { "email": "…", "url": "…", "expiresAt": "…" }`

## Planes y módulos

### Módulos

Catálogo fijo: lo define el backend, la consola solo lo lee. Cada módulo
habilita un grupo de pantallas del ERP y los endpoints que las sirven; el
backend responde `403 MODULE_NOT_ENABLED` a una empresa que llama un
endpoint de un módulo que no tiene.

| Código | Módulo | Pantallas del ERP |
|---|---|---|
| `base` | Base (siempre incluido) | Dashboard, Clientes, Productos y stock, Unidades, Reportería, Mantenimientos, Usuarios y roles, Auditoría, Configuración |
| `pos` | Punto de venta | POS, Caja y cortes, Devoluciones |
| `fel` | Facturación FEL | Facturación, FEL · SAT |
| `inventory_plus` | Inventario avanzado | Variantes, Conteo físico, Transferencias, Materia prima |
| `purchases` | Compras | Compras y OCs, Cuentas por pagar |
| `quotes` | Cotizaciones y proyectos | Cotizaciones, Proyectos |
| `commercial` | Comercial | Promociones, Fidelización, Cuentas por cobrar |
| `accounting` | Contabilidad | Contabilidad, Centros de costo, Presupuestos, Mayor, Estados financieros, Bancos, Conciliación, Activos fijos |
| `payroll` | Planilla | Planilla |
| `ai` | Asistente de IA | Tino en el ERP y en WhatsApp |

#### `GET /api/platform/modules`
→ `200 [{ "code": "pos", "name": "Punto de venta", "description": "…", "alwaysOn": false }]`

### Límites

`maxUsers` (usuarios activos), `maxBranches` (sucursales activas),
`maxFelPerMonth` (documentos FEL emitidos en el mes calendario) y
`maxAiMessagesPerMonth` (mensajes del asistente en el mes). `null` = ilimitado.
El ERP rechaza crear (o reactivar) un usuario o una sucursal, o certificar un
FEL, por encima del límite con `409 LIMIT_REACHED`
(`{ "code": "LIMIT_REACHED", "limit": "maxUsers", "value": 5, "message": "…" }`).
FEL cuenta los certificados desde el día 1 del mes en hora de Guatemala.

**Cumplimiento de módulos.** El login de la app devuelve `enabledModules`; la
app oculta lo demás. Cada request de una empresa (usuario o agente) a una ruta
de un módulo que no tiene responde `403 MODULE_NOT_ENABLED`. El mapa de rutas
vive en `ModuleCatalog.java` (y el de pantallas en `maya-ui/src/lib/modules.js`);
ventas, pagos, proveedores y existencias son de `base` porque los usan varios
módulos. Al guardar un plan o una suscripción se limpia el caché (30 s).

Las empresas que existían antes de los planes quedaron en `completo`; una
empresa sin suscripción (p. ej. la del seed de desarrollo) recibe `completo`
la primera vez que se consulta.

### Planes

```json
{
  "id": 2, "code": "comercial", "name": "Comercial", "description": "…", "price": 1200,
  "modules": ["base", "pos", "fel", "inventory_plus", "purchases", "quotes", "commercial"],
  "limits": { "maxUsers": 15, "maxBranches": 3, "maxFelPerMonth": 3000, "maxAiMessagesPerMonth": null },
  "active": true, "companiesCount": 2
}
```
`modules` siempre incluye `base`. Un plan inactivo no se ofrece para empresas
nuevas, pero las que ya lo tienen lo conservan. `price`: quetzales al mes,
`≥ 0`, hasta 2 decimales (`NUMERIC(12,2)`). Como todo el dinero, solo lo ve
`owner`: a los demás roles les llega `null`.

#### `GET /api/platform/plans`
→ `200` lista de planes (activos e inactivos), ordenados por nombre.

#### `POST /api/platform/plans` (solo `owner`)
`{ code, name, description, price, modules, limits }` → `201` el plan. `price` es obligatorio.
`code`: minúsculas, números y guion bajo; único (`409 CODE_TAKEN`).

#### `PATCH /api/platform/plans/{id}` (solo `owner`)
Cualquier subconjunto de `{ name, description, price, modules, limits, active }`.
El código no cambia. Cambiar módulos o límites afecta en el acto a todas las
empresas del plan (salvo sus excepciones).
→ `200` el plan.

### Plan de una empresa

#### `GET /api/platform/companies/{id}/subscription`
```json
{
  "plan": { "id": 2, "code": "comercial", "name": "Comercial" },
  "overrides": { "enabled": ["ai"], "disabled": ["commercial"] },
  "limitOverrides": { "maxUsers": 20 },
  "priceOverride": 1000,
  "effective": {
    "price": 1000,
    "modules": ["base", "pos", "fel", "inventory_plus", "purchases", "quotes", "ai"],
    "limits": { "maxUsers": 20, "maxBranches": 3, "maxFelPerMonth": 3000, "maxAiMessagesPerMonth": null }
  },
  "usage": { "users": 8, "branches": 2, "felThisMonth": 412, "aiMessagesThisMonth": 96 }
}
```
Reglas (las mismas de `src/lib/plans.js`):
`effective.modules = base ∪ (plan ∪ enabled) − disabled`;
`effective.limits[k] = limitOverrides[k] ?? plan.limits[k]`;
`effective.price = priceOverride ?? plan.price` (precio pactado con la empresa).

#### `PUT /api/platform/companies/{id}/subscription` (solo `owner`)
```json
{ "planId": 2, "overrides": { "enabled": ["ai"], "disabled": [] }, "limitOverrides": { "maxUsers": 20 }, "priceOverride": null }
```
Reemplaza todo. El backend normaliza las excepciones (solo activa lo que el
plan no trae, solo quita lo que sí trae, nunca `base`). Bajar un límite por
debajo del uso actual se permite: lo ya creado se conserva y solo se bloquea lo
nuevo.
→ `200` el mismo objeto que el `GET`.

### Permisos del rol de una empresa

El ERP hace cumplir en el backend los permisos «clave|acción» del rol de cada
usuario (también cuando actúa TINO con el token del usuario). Por empresa hay
dos modos: `audit` deja pasar y anota lo que el rol no permitía; `enforce`
responde `403 PERMISSION_DENIED`. El modo por defecto lo fija el servidor
(`PERMISSIONS_MODE`, `audit` si no se define).

#### `GET /api/platform/companies/{id}/permissions`
```json
{ "mode": null, "defaultMode": "audit", "effectiveMode": "audit" }
```
`mode`: el propio de la empresa; `null` (o ausente) = usa el del servidor.

#### `PUT /api/platform/companies/{id}/permissions` (solo `owner`)
```json
{ "mode": "enforce" }
```
`"audit"`, `"enforce"` o `null` (volver al del servidor). Otro valor → `400`.
→ `200` el mismo objeto que el `GET`.

#### `GET /api/platform/companies/{id}/permission-denials?days=7`
Lo negado (`enforced`) o lo que se habría negado (modo `audit`) en los últimos
`days` días (1 a 90; 7 por defecto), agrupado por rol, operación y regla, lo
más frecuente primero (máximo 200 filas).
```json
[
  {
    "method": "POST", "rule": "POST /api/sales/*/void",
    "required": ["billing|eliminar"], "requiredLabels": ["Facturación · eliminar"],
    "roleId": 4, "roleName": "Cajero", "viaAgent": false, "enforced": false,
    "hits": 12, "lastAt": "2026-12-19T23:40:00Z", "lastPath": "/api/sales/913/void", "lastUser": "Ana López"
  }
]
```
`required`: cualquiera de esos permisos habría bastado; el primero es el de la
pantalla dueña. `roleId` `null` = usuario sin rol. `viaAgent`: la llamada la
hizo TINO. `rule` es el patrón de la regla del ERP; cuando no empieza por el
método, la operación es `method` + `rule`.

## Certificadores FEL

Con quién certifica cada empresa sus documentos electrónicos y a quién le
pregunta el ERP el nombre fiscal de un NIT. El registro es global
(`fel_certifiers`) y cada empresa usa uno, con su propio ambiente, usuario y
contraseña (`company_fel_settings`). La empresa solo ve cuál tiene, en
Facturación → Certificador y emisor; no lo cambia. La serie, la resolución y el
plazo para anular siguen siendo de la empresa.

Tener certificador solo sirve para consultar NIT. Las facturas siguen simuladas
hasta que se activa `certify`; de ahí en adelante cada venta nueva se certifica
en el ambiente asignado, y las simuladas de antes se quedan como están.

**Secretos.** La contraseña se guarda cifrada con `CREDENTIALS_KEY` (variable
del servidor) y nunca sale: `hasPassword` dice si hay una guardada.

Roles: `owner` cambia; `owner` y `support` prueban la conexión; todos leen.

#### `GET /api/platform/fel/certifiers`
```json
{
  "certifiers": [{ "id": 1, "code": "digifact", "name": "Digifact",
                   "testUrl": "https://testnucgt.digifact.com/api",
                   "prodUrl": "https://nucgt.digifact.com/gt.com.apinuc/api",
                   "active": true, "companiesCount": 2 }],
  "certifierCodes": ["digifact"],
  "credentialsKeyReady": true
}
```
`certifierCodes`: los que el ERP sabe llamar; uno nuevo requiere programar su
integración. `credentialsKeyReady` `false`: falta `CREDENTIALS_KEY` y no se
pueden guardar contraseñas.

#### `POST /api/platform/fel/certifiers` (solo `owner`)
`{ code, name, testUrl, prodUrl }` → `201`. `code` debe estar en
`certifierCodes`; ya registrado → `409 CERTIFIER_TAKEN`. Las URL van con
`https`, sin parámetros: por ahí viajan las credenciales (`http` solo hacia la
propia máquina, para un doble en pruebas).

#### `PATCH /api/platform/fel/certifiers/{id}` (solo `owner`)
Subconjunto de `{ name, testUrl, prodUrl, active }`. Desactivar uno que alguna
empresa usa → `409 CERTIFIER_IN_USE`.

#### `GET /api/platform/fel/companies`
Lista del objeto de abajo, por nombre: las empresas con el módulo `fel` y las
que tienen un certificador asignado, sin las canceladas.

#### `GET /api/platform/companies/{id}/fel`
```json
{
  "companyId": 2, "companyName": "Madera Viva", "companyCode": "MADERAVIVA", "companyStatus": "active",
  "moduleEnabled": true,
  "certifier": { "id": 1, "code": "digifact", "name": "Digifact" },
  "environment": "pruebas", "username": "USER_TEST", "hasPassword": true,
  "issuerNit": "44653948", "issuerNitValid": true,
  "certify": true,
  "issuer": { "name": "MADERA VIVA, SOCIEDAD ANÓNIMA", "isrPhrase": 2, "ivaWithholder": false,
              "establishmentCode": 1, "establishmentName": "Madera Viva",
              "address": "Km 15 Carretera a El Salvador", "postalCode": "01073",
              "municipality": "Santa Catarina Pinula", "department": "Guatemala",
              "finalConsumerMax": 2500.00 },
  "pendingDocuments": 0,
  "updatedBy": "Fernando Escobar", "updatedAt": "2026-12-23T18:00:00Z"
}
```
`certifier` `null` = sin certificador (modo simulado). `environment`: `pruebas`
| `produccion`. `issuerNit`: el NIT con que se autentica ante el certificador, el
de Configuración → Empresa en el ERP o, si está vacío, el del alta. Sin uno
válido (`issuerNitValid`) no puede autenticarse. Si `username` viene completo
(`GT.<NIT>.<usuario>`), es el NIT que trae: así son las cuentas de pruebas de
Digifact, de un NIT genérico y no del de la empresa.

`certify`: sus facturas salen de verdad. `issuer`: con qué datos; `null` si nunca
se guardaron. `isrPhrase`: `1` pagos trimestrales, `2` retención definitiva.
`establishment*` y la dirección valen para las sucursales que no tengan su propio
establecimiento. `finalConsumerMax`: desde ese monto la caja pide NIT o DPI
(`null`, sin tope). `pendingDocuments`: facturas que la SAT aún no autoriza, en
proceso o rechazadas.

#### `PUT /api/platform/companies/{id}/fel` (solo `owner`)
```json
{ "certifierId": 1, "environment": "pruebas", "username": "USER_TEST", "password": "…",
  "certify": true, "issuer": { "name": "…", "isrPhrase": 2, "…": "…" } }
```
→ `200` el mismo objeto que el `GET`. `certifierId` `null` lo quita y borra su
usuario y su contraseña. Usuario y contraseña pueden quedar pendientes: mientras
falten, el ERP no consulta NIT. `password` vacía conserva la guardada, salvo que
cambie el certificador o el ambiente: es otra cuenta y hay que escribirla
(`400` en `password`). Sin `CREDENTIALS_KEY` → `409 CREDENTIALS_KEY_MISSING`.

`certify` e `issuer` son opcionales: sin ellos se conserva lo guardado; `issuer`
se manda completo. Con `certify` activo todo es obligatorio salvo
`ivaWithholder` y `finalConsumerMax`, y lo que falte vuelve en `400` por campo
(`issuer.name`, `issuer.postalCode`, `username`…); en `certify`, si a la empresa
le falta un NIT válido. En `produccion` la cuenta tiene que ser del NIT de la
empresa (`400` en `username`). Quitar el certificador apaga `certify`.

Con facturas por certificar no se cambia de certificador ni de ambiente
→ `409 FEL_PENDING`: solo pueden salir por donde se emitieron.

#### `POST /api/platform/companies/{id}/fel/test` (`owner`, `support`)
Autentica con lo guardado, sin certificar nada. Siempre `200`:
`{ "ok": true, "message": "Conexión correcta con Digifact (pruebas).", "issuerName": "…" }`.
`issuerName`: el nombre que la SAT tiene para el NIT de la cuenta, o `null`.

## Diseños de factura

Con qué diseño salen las facturas que se imprimen, se descargan y se envían. El
catálogo es global (`invoice_designs`), a cada empresa se le habilitan los que
puede usar y ella elige uno por área en su ERP.

Un diseño es un **papel**, una **base** (la estructura, programada en el ERP) y
**opciones**. Lo fiscal —emisor, cliente, documento, totales, certificación y
avisos de anulada, de prueba o en proceso— no es una opción: lo llevan todos.

**Versiones.** Lo que se guarda es un borrador; publicar crea una versión, que ya
no cambia. Cada factura se queda con la versión con que se emitió: publicar otra,
retirar el diseño o quitárselo a la empresa solo afecta a las facturas nuevas.

**«Rollo estándar»** (`standard`) es el ticket de siempre: lo tienen todas las
empresas y no se edita, se retira ni se quita. Sí se duplica.

Roles: `owner` cambia; todos leen y ven la vista previa.

#### `GET /api/platform/invoice-designs`
```json
{
  "designs": [{
    "id": 5, "name": "Carta con franja", "status": "published", "standard": false,
    "company": null,
    "style": { "paper": "letter", "base": "band", "options": { "color": "#1d6b57", "companyColor": false,
              "logo": true, "productCode": false, "discountColumn": true, "payment": true,
              "cashier": true, "signature": true, "hideVoidReason": false, "voidFrame": true,
              "voidMark": { "x": 50, "y": 45.5, "size": 40, "angle": -20 } } },
    "version": 2, "changed": false, "companiesCount": 2,
    "updatedBy": "Ana López", "updatedAt": "2026-12-29T18:00:00Z",
    "html": "<!DOCTYPE html>…"
  }],
  "bases": { "roll_80": ["classic", "modern"], "half_letter": ["classic", "modern", "band"], "letter": ["classic", "modern", "band"] }
}
```
Primero el estándar y luego por nombre. `status`: `draft` | `published` | `retired`.
`company` `{ id, name }`: es de esa empresa y no se puede habilitar a otra; `null`,
de cualquiera. `style`: lo último guardado. `version`: la última publicada, `null` si
nunca. `changed`: `style` tiene cambios sin publicar. `companiesCount`: cuántas lo
tienen habilitado (0 en el estándar, que es de todas). `html`: `style` dibujado con
una venta de ejemplo, una página completa. `bases`: las que hay para cada papel.

`options`: `color` (`#rrggbb`) con `companyColor` usa el color de la marca de la
empresa y `color` solo si no tiene; `signature` agrega la línea de firma siempre
(las ventas al crédito la llevan aunque esté apagado); `hideVoidReason` quita el
motivo de una anulada, que siempre dice «ANULADA». En el rollo no se usan
`color`, `companyColor` ni `discountColumn`: el descuento va bajo el producto.

`voidFrame`: «ANULADA» con marco o sin él; `null` o ausente, como el papel (en una
hoja sí, en un rollo no). `voidMark`: dónde va; `null` o ausente, en su lugar, bajo
el encabezado. `x` y `y` son el centro de la palabra y `size` su ancho, en
porcentaje de lo que se imprime del papel (sin márgenes; en el rollo, del largo de
la venta; en una hoja, de la primera). `angle`: grados a favor del reloj, de -180 a
180. No baja de 28 mm de ancho, y si no cabe se encoge o se corre: siempre sale
entera. En `html` va en `.sello[data-mark="x,y,size,angle"]`; en su lugar, en
`.aviso` (rollo) o `.anulada` (hojas).

#### `GET /api/platform/invoice-designs/{id}`
Uno solo, con la misma forma.

#### `POST /api/platform/invoice-designs` (solo `owner`)
`{ "name", "companyId", "style" }` → `201`, en `draft`. `companyId` `null`: para
cualquier empresa. Nombre repetido → `409 DESIGN_TAKEN`; papel, base u opciones que
no existen → `400`.

#### `PUT /api/platform/invoice-designs/{id}` (solo `owner`)
El mismo cuerpo, completo. No publica. Hacerlo de una empresa cuando otra ya lo
tiene → `409 DESIGN_IN_USE`. El estándar → `409 STANDARD_DESIGN`.

#### `POST /api/platform/invoice-designs/{id}/duplicate · /publish · /retire` (solo `owner`)
- `duplicate` → `201`, un borrador igual que se llama «Copia de …».
- `publish` crea la versión siguiente, o ninguna si no hay cambios. También vuelve a
  ofrecer uno retirado.
- `retire`: ya no se habilita a más empresas; quien lo tiene lo conserva.

#### `DELETE /api/platform/invoice-designs/{id}` (solo `owner`)
Solo un borrador que nunca se publicó → `204`. Publicado → `409 DESIGN_PUBLISHED`.

#### `POST /api/platform/invoice-designs/preview`
`{ "style": { … }, "sample": "normal" }` → `{ "html": "<!DOCTYPE html>…" }`. No guarda
nada. `sample`: `normal` | `long` (muchos productos) | `note` (nota de crédito) |
`voided` | `pending` (en proceso de certificación).

#### `GET /api/platform/companies/{id}/invoice-designs`
```json
{
  "companyId": 2,
  "designs": [{ "id": 5, "name": "Carta con franja", "status": "published", "standard": false,
                "exclusive": false, "style": { "…": "…" }, "version": 2, "enabled": true, "areas": ["proyectos"] }]
}
```
Los publicados que se le pueden habilitar y los que ya tiene, aunque se hayan
retirado. Sin borradores ni los que son de otra empresa. `style` es el de la versión
publicada. `areas`: dónde lo usa hoy (`pos` | `salud` | `proyectos`).

#### `PUT /api/platform/companies/{id}/invoice-designs/{designId}` (solo `owner`)
`{ "enabled": false, "confirm": false }` → el mismo objeto que el `GET`. Quitar uno
que usa en alguna área pide `confirm: true`; sin él → `409 DESIGN_IN_USE` y el
mensaje dice cuáles. Al confirmar, esas áreas vuelven al estándar en las facturas
nuevas. Habilitar un borrador, uno retirado o el de otra empresa →
`409 DESIGN_NOT_AVAILABLE`. El estándar → `409 STANDARD_DESIGN`.

## Uso y costos

Dinero (`priceGtq`, `revenueGtq`, `costUsd`, `costGtq`, `marginGtq`,
`marginPct`): solo `owner`; para `support` y `viewer` esas llaves vienen en
`null` y el resto (consumo, límites, alertas) igual.

Reglas (las mismas de `src/lib/usage.js`):

- **Mensaje de IA** (lo que cuenta contra `maxAiMessagesPerMonth`): un turno
  del cliente que el agente respondió (`agent_turns` completados). Las llamadas
  internas al modelo (respaldo, resúmenes) cuestan pero no cuentan.
- **Costo de una llamada (USD)**, congelado al registrarla en `agent_runs.cost_usd`
  con los precios vigentes de `ai_models`:
  `((tokens_in − tokens_cached) × input_cost_1k + tokens_cached × cached_cost_1k + tokens_out × output_cost_1k) / 1000`.
  `tokens_in` incluye los cacheados (así lo reporta el proveedor).
- **Límite** (`maxAiMessagesPerMonth`): agents-services lo lee del ERP
  (`GET /api/company/ai-limit`, cacheado 5 min) y, al agotarse, responde un aviso
  fijo sin llamar al modelo («te atiende un asesor»; en el asistente del ERP, el
  motivo). Ese turno queda `escalated` (`AI_LIMIT`): no cuesta ni cuenta. El texto
  al cliente es `mensajes.limite_ia` del playbook. Si el ERP no responde, no se corta.
- **Imágenes de ejemplo (renders)**: cada una cuesta `ai_models.image_cost` del
  modelo de imágenes, congelado en `render_jobs.cost_usd` al terminar (las
  fallidas no se cuentan). No cuentan como mensaje de IA.
- **Lectura de fotos**: una llamada aparte al modelo con la imagen; se registra
  en `agent_runs` con `kind = vision` y su costo por tokens como cualquier llamada.
- **Costo directo** de la empresa en el mes = suma de sus llamadas (respuestas,
  resúmenes y lectura de fotos) + imágenes de ejemplo + plantillas de WhatsApp
  (cuando existan).
- **Ingreso estimado** = `effective.price` si la empresa estaba `active` al cierre
  del mes (o hoy, si está en curso); prueba, suspendida o cancelada = 0. Cuando
  exista facturación (fase 7), se reemplaza por lo facturado.
- **Margen** = ingreso − costo × `fx.usdToGtq` (`PLATFORM_FX_USD_GTQ`);
  `marginPct` es `null` sin ingreso.
- **Mes**: `YYYY-MM` en hora de Guatemala (UTC−6). Por defecto el actual
  (`partial: true`). Mes inválido o futuro → `400 VALIDATION`.
- **Alertas**: límites con `level` `near` (≥ 80 %) u `over` (> 100 %).
  Usuarios y sucursales solo se reportan en el mes en curso (son una foto).

#### `GET /api/platform/usage?month=2026-10`
```json
{
  "month": "2026-10", "partial": true, "fx": { "usdToGtq": 7.75 },
  "totals": { "companies": 5, "aiTurns": 336, "felCount": 1257,
              "revenueGtq": 1000, "costUsd": 4.44, "costGtq": 34.43, "marginGtq": 965.57, "marginPct": 96.6 },
  "items": [{
    "company": { "id": 2, "code": "MADERAVIVA", "name": "Madera Viva", "status": "active" },
    "plan": { "id": 2, "code": "comercial", "name": "Comercial" },
    "priceGtq": 1000, "revenueGtq": 1000, "costUsd": 1.27, "costGtq": 9.82, "marginGtq": 990.18, "marginPct": 99,
    "aiTurns": 96, "felCount": 412,
    "limits": [{ "key": "maxAiMessagesPerMonth", "used": 96, "limit": 120, "level": "near" }]
  }]
}
```
`company.status` es el estado al cierre del mes. Entran las empresas que
existían ese mes, salvo las canceladas sin consumo ni ingreso.

#### `GET /api/platform/companies/{id}/usage?month=2026-10`
```json
{
  "month": "2026-10", "partial": true, "fx": { "usdToGtq": 7.75 }, "status": "active",
  "priceGtq": 1000, "priceSource": "override", "revenueGtq": 1000,
  "costUsd": 1.27, "costGtq": 9.82, "marginGtq": 990.18, "marginPct": 99,
  "ai": {
    "turns": 96, "calls": 114, "tokensIn": 526400, "tokensCached": 249600, "tokensOut": 39760, "costUsd": 1.37,
    "images": { "count": 2, "costUsd": 0.084 },
    "byModel":   [{ "model": "gpt-4o", "provider": "openai", "calls": 97, "tokensIn": 489200, "tokensCached": 241800, "tokensOut": 35980, "costUsd": 1.28 },
                  { "model": "gpt-image-1", "provider": "openai", "calls": 2, "images": 2, "tokensIn": 0, "tokensCached": 0, "tokensOut": 0, "costUsd": 0.084 }],
    "byKind":    [{ "kind": "turn", "calls": 96, "costUsd": 1.26 }, { "kind": "summary", "calls": 12, "costUsd": 0.0048 },
                  { "kind": "vision", "calls": 4, "costUsd": 0.0204 }, { "kind": "image", "calls": 2, "costUsd": 0.084 }],
    "byChannel": [{ "channel": "erp", "turns": 29, "costUsd": 0.38 }, { "channel": "whatsapp", "turns": 67, "costUsd": 0.88 }]
  },
  "whatsapp": { "templates": 0, "costUsd": 0 },
  "fel": { "count": 412 },
  "daily": [{ "date": "2026-10-01", "turns": 6, "costUsd": 0.079 }],
  "limits": [{ "key": "maxUsers", "used": 8, "limit": 20, "level": "ok" }],
  "history": [{ "month": "2026-10", "aiTurns": 96, "felCount": 412, "revenueGtq": 1000, "costUsd": 1.27, "costGtq": 9.82, "marginGtq": 990.18, "marginPct": 99 }]
}
```
`history`: los últimos 6 meses en que la empresa existía, del más reciente al
más antiguo (ingreso con el precio de hoy: aún no hay historial de precios).
`byChannel`: cada llamada e imagen va al canal de su conversación (`erp`,
`whatsapp`, `web`, `api`), resúmenes incluidos. `kind`: `turn` | `summary` | `vision` (lectura de fotos) | `image`
(renders, de `render_jobs`). Una fila de `byModel` con `images` es un modelo de
imágenes: cobra por imagen, no por tokens.

**Dónde sale cada dato.** IA: agents-services (`GET /v1/admin/usage?month=` por
empresa y `GET /v1/admin/usage/tenants/{id}?month=&months=6` con el detalle,
diario e historial), que stack-line-services lee con `AGENT_KEY_PLATFORM`; sobre
`agent_runs` con `tenant_id`, `channel`, `kind` (`turn`/`summary`/`vision`) y
`cost_usd` (changeset 16; el histórico se costeó con los precios de ese día) y
`render_jobs.cost_usd`. Tipo de cambio: `PLATFORM_FX_USD_GTQ` (7.75 por defecto). FEL, usuarios y sucursales: el ERP
(`fel_documents` certificados en el mes, `users` activos sin los de sistema,
`branches` activas).

## IA: modelos, agentes y asistente por empresa

Vive en agents-services (`/v1/admin/ai/*`, llave `AGENT_KEY_PLATFORM` con el
scope `admin`); la consola llega por stack-line-services como
`/api/platform/ai/*` y `/api/platform/companies/{id}/ai*`. stack-line-services
aplica el rol y reenvía; el nombre del operador viaja en `X-Operator-Name`
(URL-encoded) para firmar las versiones de prompt. Sin la llave →
`503 AI_NOT_CONFIGURED`; llave rechazada → `502 AI_AUTH`. Cada escritura invalida el caché de
contexto del agente (`ExecutionContextResolver`) para ese tenant o para todos.

Roles: `owner` cambia todo; `support` solo edita el playbook; `viewer` lee.

**Secretos.** Ni las llaves de los proveedores ni los tokens de WhatsApp
viajan a la consola: solo `credentialRef` (nombre de la variable o del secreto)
y `credentialSet` / `tokenSet` (si está puesto).

Reglas (las mismas de `src/lib/ai.js`):

- Un agente de empresa responde ⇔ la empresa tiene el módulo `ai` ∧ está
  `active` o `trial` ∧ `policy.enabled` ∧ el agente está encendido y no archivado.
- Modelo, respaldo, modelo de imágenes y temperatura efectivos = los del agente
  de la empresa o, si los deja vacíos, los del tipo.
- Herramientas efectivas = las del tipo, o solo las que el agente de la empresa
  conserva (nunca otras).
- El modelo de imágenes del agente (`imageModelId`, opcional) es un modelo
  activo con `generatesImages`; sin él no hay renders aunque el playbook los
  pida. Leer fotos necesita que el modelo efectivo tenga `supportsVision`.
- Un agente con herramientas necesita un modelo con `supportsTools`. El
  respaldo, si hay, es otro modelo activo. `temperature` 0–1, `maxToolLoops`
  0–10, `responseTimeoutMs` 5 000–120 000.
- El `mode` de una herramienta (`read`/`write`) lo dicta el código del agente;
  la consola solo elige cuáles, `autoApprove` y `maxAmount` (Q) de las de escritura.
- Un modelo en uso (por un agente o una empresa) no se desactiva:
  `409 MODEL_IN_USE`. Cambiar precios no recalcula lo registrado.

#### `GET /api/platform/ai/catalog`
```json
{
  "providers": [{ "id": 1, "code": "openai", "name": "OpenAI", "credentialRef": "OPENAI_API_KEY", "credentialSet": true, "active": true }],
  "models": [{ "id": 1, "providerId": 1, "provider": { "id": 1, "code": "openai", "name": "OpenAI", "credentialSet": true },
               "modelName": "gpt-4o", "contextWindow": 128000,
               "inputCost1k": 0.0025, "cachedCost1k": 0.00125, "outputCost1k": 0.01,
               "supportsTools": true, "supportsCache": true, "supportsVision": true,
               "generatesImages": false, "imageCost": 0, "active": true,
               "usedBy": ["ventas"], "companiesCount": 0 }],
  "tools": [{ "name": "cotizaciones.issue", "mode": "write", "group": "cotizacion", "description": "Emite la cotización en el ERP" }]
}
```
`tools` es el catálogo del código (`ToolCatalog`), no de la base.

#### `POST /api/platform/ai/models` (solo `owner`)
`{ providerId, modelName, contextWindow, inputCost1k, cachedCost1k?, outputCost1k, supportsTools, supportsCache, supportsVision, generatesImages, imageCost }`
→ `201`. Nombre repetido en el proveedor → `409 MODEL_TAKEN`. Requiere la
columna nueva `ai_models.cached_cost_1k`. `imageCost` (USD por imagen, ≥ 0) es
obligatorio con `generatesImages`; columnas `ai_models.supports_vision` (07),
`image_cost` (09) y `generates_images` (11) de agents-services.

#### `PATCH /api/platform/ai/models/{id}` (solo `owner`)
Subconjunto de `{ contextWindow, inputCost1k, cachedCost1k, outputCost1k, supportsTools, supportsCache, supportsVision, generatesImages, imageCost, active }`.
Quitar `generatesImages` a un modelo que un agente usa para imágenes → `409 MODEL_IN_USE`.

#### `GET /api/platform/ai/agents`
```json
[{ "id": 1, "code": "ventas", "name": "Ventas (Tino)", "kind": "conversational", "description": "…",
   "modelId": 1, "fallbackModelId": 2, "imageModelId": 3, "temperature": 0.2, "maxToolLoops": 5, "responseTimeoutMs": 30000, "active": true,
   "prompt": { "id": 2, "version": 2, "createdBy": "Fernando Escobar", "createdAt": "…" },
   "tools": [{ "pattern": "cotizaciones.issue", "mode": "write", "autoApprove": false, "maxAmount": 25000 }],
   "companiesCount": 2 }]
```
`kind`: `conversational` (atiende canales) o `internal` (p. ej. el resumen).
Requiere columnas nuevas `ai_agents.name`, `kind`, `description`.

#### `PATCH /api/platform/ai/agents/{id}` (solo `owner`)
Subconjunto de `{ modelId, fallbackModelId, imageModelId, temperature, maxToolLoops, responseTimeoutMs, tools, active }`.
`imageModelId` es `ai_agents.image_model_id` (09); `null` = sin renders.
`tools` reemplaza la lista completa (`ai_agent_tools`).

#### `GET /api/platform/ai/agents/{id}/prompts`
Versiones de la más nueva a la más vieja: `[{ id, version, body, createdBy, createdAt, active }]`.

#### `POST /api/platform/ai/agents/{id}/prompts` (solo `owner`)
`{ body, activate = true }` (mínimo 20 caracteres) → `201` la versión nueva
(`ai_prompt_versions`), activa si `activate`.

#### `POST /api/platform/ai/agents/{id}/prompts/{promptId}/activate` (solo `owner`)
Vuelve a una versión anterior → `200` el agente.

### Tres capas del prompt

Cada turno junta, en este orden: **identidad de Tino** (global) → **rol del tipo
de agente** → **instrucciones del agente de la empresa** (prevalecen). Después
van el playbook del agente, los datos del hilo y los mensajes.

#### Proveedores (solo `owner` escribe)
`POST /api/platform/ai/providers` `{ code, name, baseUrl, authType, credentialRef }` → `201`.
`code` debe estar en `catalog.providerCodes` (los que el código sabe llamar) y no
estar registrado. `authType`: `bearer` | `x-api-key`. `credentialRef` es el
**nombre** de la variable (`^[A-Z][A-Z0-9_]{2,119}$`), nunca la llave.
`PATCH /api/platform/ai/providers/{id}` subconjunto de `{ name, baseUrl, authType, credentialRef, active }`.
Desactivar uno cuyos modelos usa algún agente → `409 PROVIDER_IN_USE`.
`catalog.providers[]` trae además `baseUrl`, `authType` y `modelsCount`.

#### Identidad de Tino
`GET /api/platform/ai/identity` → `{ active: Version | null, versions: [Version] }`
(`Version` = `{ id, version, body, createdBy, createdAt, active }`).
`POST /api/platform/ai/identity` `{ body, activate = true }` (≥ 20 caracteres, `owner`) → `201` el `GET`.
`POST /api/platform/ai/identity/{promptId}/activate` (`owner`) → el `GET`.
Nace vacía: sin identidad el prompt empieza por el rol del tipo.

#### Tipos de agente
`GET /api/platform/ai/agents` trae además `archived` y `tenantAgentsCount`.
`POST /api/platform/ai/agents` (`owner`)
`{ code, name, kind, description?, prompt, modelId, fallbackModelId?, imageModelId?, temperature, maxToolLoops, responseTimeoutMs, tools }`
→ `201`. `code` `^[a-z][a-z0-9_]{1,59}$`, único; `kind` `conversational` | `internal`;
`prompt` es la v1 del rol (≥ 20). Mismas reglas que el `PATCH`.
`PATCH /api/platform/ai/agents/{id}` acepta además `name` y `description`.
`POST /api/platform/ai/agents/{id}/archive` | `/restore` (`owner`). No se archiva uno
con agentes de empresa (`409 TYPE_IN_USE`) ni uno del sistema (`resumen`, `409 TYPE_SYSTEM`).

## Agentes de la empresa

Solo operadores de plataforma (el ERP de la empresa no ve nada de esto). Vive en
agents-services (`/v1/admin/tenants/{id}`); stack-line-services comprueba que la
empresa exista y el rol. Roles: leer, cualquiera; ajustes, alta, edición y
archivo, `owner`; instrucciones y playbook, `owner` o `support`.

Un **agente de empresa** es una instancia de un tipo conversacional. Puede haber
varios, incluso del mismo tipo (p. ej. «Ventas WhatsApp» y «Ventas Web»). Lo nulo
hereda del tipo; las herramientas solo se pueden quitar (el tipo es el techo:
modo, tope y auto-aprobación son los del tipo). Un canal lo atiende un solo
agente a la vez. Archivar cierra sus canales; su historial se conserva.

#### `GET /api/platform/companies/{id}/agents`
```json
{
  "tenantId": 2,
  "policy": { "enabled": true, "quoteLimit": 25000, "escalationUser": "Ana López", "tone": "cercano", "locale": "es-GT" },
  "channels": [
    { "id": 10, "kind": "whatsapp", "accountRef": "wa:50244442020", "tenantAgentId": 5, "name": null,
      "staffTenantAgentId": null, "excludedTools": [], "staffExcludedTools": [] },
    { "id": 20, "kind": "web", "accountRef": "web:wk_…", "tenantAgentId": 6, "name": "Tienda en línea" },
    { "id": null, "kind": "erp", "accountRef": "erp:2", "tenantAgentId": null, "name": null }
  ],
  "agents": [{
    "id": 5, "tenantId": 2, "agentId": 1, "agentCode": "ventas", "agentName": "Ventas (Tino)", "kind": "conversational",
    "name": "Ventas WhatsApp", "modelId": null, "fallbackModelId": null, "imageModelId": null, "temperature": null,
    "effective": { "modelId": 1, "fallbackModelId": 2, "imageModelId": 3, "temperature": 0.2,
                   "tools": [{ "pattern": "productos.search", "mode": "read", "autoApprove": true, "maxAmount": null }] },
    "tools": null,
    "instructions": { "id": 1, "version": 2, "body": "…", "createdBy": "…", "createdAt": "…", "active": true },
    "playbook": { "version": 3, "updatedAt": "…", "updatedBy": "…", "config": {} },
    "channelIds": [10], "active": true, "archived": false, "createdAt": "…"
  }],
  "webChannels": [{
    "id": 20, "name": "Tienda en línea", "publicKey": "wk_AbCd…", "allowedOrigins": ["https://www.maderaviva.gt"],
    "title": "Madera Viva", "greeting": "¡Hola! …", "color": "#2F5D3A", "active": true, "tenantAgentId": 6, "createdAt": "…"
  }],
  "widgetScriptUrl": "https://app.stackline.gt/v1/web/widget.js",
  "plannerWidgets": [{
    "id": 30, "name": "Planificador Madera Viva", "publicKey": "pk_AbCd…", "allowedOrigins": ["https://www.maderaviva.gt"],
    "title": null, "accentColor": "#8B6549", "lang": "es",
    "categoryIds": [2, 16],
    "projectTypes": [],
    "fitThresholdPct": 90, "retentionDays": 7, "maxOptions": 10, "contactWhatsapp": "50212345678",
    "chatCatalog": true, "catalogWords": ["opciones", "qué tienen"], "compareMax": 3, "tinoStyle": "classic",
    "thinkPhrases": [], "renderPhrases": ["Lijando los bordes…"],
    "active": true, "tenantAgentId": 7, "createdAt": "…"
  }],
  "plannerScriptUrl": "https://app.stackline.gt/v1/planner/embed.js",
  "catalogCategories": [
    { "id": 2, "name": "Pérgolas y Terrazas", "parentId": null },
    { "id": 16, "name": "Jardines", "parentId": null },
    { "id": 17, "name": "Juegos", "parentId": 16 }
  ]
}
```
`policy` es `agent_tenant_policies` (sin fila = apagado). El canal del ERP
(`erp:{id}`) siempre se ofrece; con `id: null` aún no existe y se crea al
asignarlo. `tools: null` = todas las del tipo. Sin playbook propio, `playbook`
trae el general del tipo con `version: 0`.

#### `PUT /api/platform/companies/{id}/agents/policy` (`owner`)
`{ enabled, quoteLimit, escalationUser, tone, locale }` → el `GET`.

#### `POST /api/platform/companies/{id}/agents` (`owner`)
`{ agentId, name, …lo del PATCH }` → `201` el `GET`. El tipo debe ser
conversacional, activo y no archivado; el nombre, único en la empresa.

#### `PATCH /api/platform/companies/{id}/agents/{agentId}` (`owner`)
Subconjunto de `{ name, modelId, fallbackModelId, imageModelId, temperature, tools, active, channelIds, includeErp }` → el `GET`.
`null` en modelos o temperatura = heredar. `tools: null` = todas las del tipo; una
lista = solo esas (fuera del tipo → `400`). `channelIds` reemplaza los canales del
agente (solo canales de la empresa); `includeErp: true` agrega el del ERP (lo crea
si falta). Lo efectivo se valida con las reglas de un agente.

#### `POST /api/platform/companies/{id}/agents/{agentId}/archive` (`owner`)
→ el `GET`.

#### Instrucciones (`owner`, `support`)
`GET …/agents/{agentId}/instructions` → `[Version]` (de la más nueva a la más vieja).
`POST …/agents/{agentId}/instructions` `{ body, activate = true }` (≥ 20) → `201` la lista.
`POST …/agents/{agentId}/instructions/{versionId}/activate` → la lista.
`POST …/agents/{agentId}/instructions/clear` → la lista (sin instrucciones activas).

#### `PUT /api/platform/companies/{id}/agents/{agentId}/playbook` (`owner`, `support`)
`{ config }` → el `GET`. Inserta una versión nueva del playbook de ese agente y
desactiva la anterior. Mismo `config` de siempre (ver reglas abajo).

Reglas del `config` del playbook (las valida la consola):
`limites.monto_maximo` > 0, `limites.lineas_maximas` entero > 0,
`limites.mostrar_precios` ∈ {`unitario`, `total`}, `cotizacion.cierre.inactividad_horas`
entero ≥ 0, claves de `datos_requeridos` únicas (`[a-z0-9_]`, nunca
`cliente`/`lineas`). Lo que la consola no edita (`mensajes`, `audiencias`) se conserva.
Fotos e imágenes (`imagenes`: WhatsApp, chat web y planificador): `aceptar`, `max_por_turno` (1–5),
`generar_renders` (requiere `aceptar`), `renders_max` (1–5; en el planificador, renders por diseño). Productos fuera del
catálogo (`cotizacion.productos_nuevos`): `permitido`, `lineas`, `mensaje_fuera_de_linea`.

#### Canal web (`owner`)
Un widget de chat que la empresa pega en su página. Cada uno es un canal
`web` (`account_ref = web:{publicKey}`) atendido por un agente de la empresa.
- `POST …/agents/web-channels` `{ name, allowedOrigins, title?, greeting?, color?, tenantAgentId? }` → `201` el `GET`.
- `PATCH …/agents/web-channels/{channelId}` subconjunto de lo anterior + `active` → el `GET`.
  `tenantAgentId: null` lo deja sin agente (no responde).

`allowedOrigins`: 1–10 orígenes `https://host[:puerto]`, o `https://*.dominio`
para sus subdominios (`http` solo en `localhost`). `color` `#RRGGBB`; `title`
≤ 60; `greeting` ≤ 300. `publicKey` (`wk_` + 24) no es secreta: va en el HTML.
`widgetScriptUrl` es nulo si falta `AGENT_PUBLIC_URL` en agents-services.

Código para la página: `<script src="{widgetScriptUrl}" data-key="{publicKey}" charset="utf-8" async></script>`
(opcional `data-position="left"`, `data-open="true"`, `data-lang="en"`).

Lo público (agents-services, `/v1/web`, Caddy lo publica): `GET /v1/web/widget.js`,
`GET /v1/web/{key}/config`, `POST /v1/web/{key}/messages`
(`{ session, id, text }` como `text/plain` para evitar el preflight →
`{ messages: [texto], choices: [{ id, label }] }`). Se valida el `Origin`
contra los dominios del widget (`403`) y hay límite por sesión, IP y widget
(`429` con `Retry-After`). Al visitante solo le llegan textos y opciones,
nunca las tarjetas del panel. Es anónimo: el agente pide nombre y teléfono
para cotizar (`cotizacion.cliente_nuevo` con `telefono`).

#### Planificador por presupuesto (`owner`)
Un bloque fijo que la empresa inserta en su página: el visitante indica su
presupuesto y arma opciones valoradas con precios del ERP (semáforo contra el
monto), conversa con un agente, pide renders y al final contacta a un asesor por
WhatsApp con su diseño escrito. **No crea cotización ni prospecto en el ERP.**
Cada uno es un canal `planner` (`account_ref = planner:{publicKey}`) atendido por
un agente de la empresa (o ninguno: entonces funciona sin chat).
- `POST …/agents/planner-widgets` `{ name, allowedOrigins, categoryIds?, projectTypes?, title?, accentColor?, lang?, fitThresholdPct?, retentionDays?, maxOptions?, contactWhatsapp?, chatCatalog?, catalogWords?, compareMax?, tinoStyle?, thinkPhrases?, renderPhrases?, tenantAgentId? }` → `201` el `GET`.
- `PATCH …/agents/planner-widgets/{channelId}` subconjunto de lo anterior + `active` → el `GET`.
  `tenantAgentId: null` lo deja sin agente; `contactWhatsapp: ""` quita el botón de contacto.

Reglas (las valida agents-services; la consola avisa antes):
- `categoryIds`: 0–12 ids de categorías del ERP de la empresa, sin repetir. El
  visitante elige una categoría y luego un producto de la lista (con foto y
  precio de referencia); cada categoría incluye sus subcategorías. Solo
  productos vendibles y activos; uno vendido por m² se cotiza por el área de sus
  medidas (largo × fondo). Una categoría que no existe → `400` en `categoryIds`.
- `projectTypes` (tipos fijos, opcional): 0–12 `{ code, label, productId }`. `code` `^[a-z][a-z0-9_]{0,39}$`, único;
  `label` 1–40; `productId` es el producto del ERP de la empresa (con plantilla de
  cálculo si se cotiza a la medida). Un producto que no existe → `400` en `projectTypes`.
- Hace falta al menos una categoría o un tipo (`400` en `categoryIds`). El ERP caído → `502 ERP_UNAVAILABLE`.
- `catalogCategories` (en el `GET`): las categorías del ERP de la empresa para
  elegir, en lista plana con `parentId`; `null` si el ERP no respondió.
- `allowedOrigins` como el canal web; `accentColor` `#RRGGBB`; `lang` `es` | `en`.
- `fitThresholdPct` 50–100 (hasta 2 decimales, por defecto 90): «justo» es pasar de ese % del presupuesto sin pasarse.
- `retentionDays` 1–90 (por defecto 7); `maxOptions` 1–26 (por defecto 10).
- `thinkPhrases` y `renderPhrases`: 0–15 frases de 1–60 caracteres, sin repetir (sin
  importar mayúsculas): lo que Tino va pensando en su nubecita mientras responde y
  mientras prepara el render. Se turnan al azar después de la primera, que siempre dice
  qué está haciendo. Vacías: las del widget, en su idioma.
- `tinoStyle` `classic` (por defecto: blanco, con el color del planificador) o
  `wood` (madera de nogal, con ojos y sonrisa celestes): cómo se ve Tino en el planificador.
- `compareMax` 1–5 (por defecto 3): cuántos productos del catálogo puede apartar el
  visitante para verlos uno por uno antes de elegir. Solo uno queda elegido; con `1`
  elige directo, sin comparar.
- `contactWhatsapp`: el WhatsApp del asesor, 8–15 dígitos con código de país (se aceptan `+`, espacios y guiones; se guardan solo los dígitos).
- `chatCatalog` (por defecto `true`): al planificar con chat o desde una imagen (sin el
  catálogo a la vista), el catálogo aparece filtrado cuando el visitante pregunta por
  las opciones; se cierra solo cuando ya no hace falta. `catalogWords`: 0–30 frases de
  1–40 caracteres, sin repetir (sin importar mayúsculas), que lo abren cuando el
  visitante ENVÍA un mensaje que las trae (filtrado por lo demás que escribió; mientras
  escribe no se abre); también se abre si el mensaje nombra un producto o una categoría
  antes de elegir uno. Tino además lo abre con la herramienta `planificador.catalogo`
  (incluida en `planificador.*`; se quita por concesión) y lo que él muestra reemplaza
  al abierto por el mensaje. La consola propone frases por idioma al crear uno.
- Renders: los del **playbook del agente** asignado (`imagenes.generar_renders` y
  `imagenes.renders_max`, por diseño) y su modelo de imágenes; no hay campo propio.
- `publicKey` (`pk_` + 24) no es secreta: va en el HTML.

Código para la página: `<div id="planificador"></div><script src="{plannerScriptUrl}" data-key="{publicKey}" data-target="#planificador" data-lang="es" async></script>`.
`plannerScriptUrl` es nulo si falta `AGENT_PUBLIC_URL` en agents-services.

stack-line-services reenvía `…/agents/planner-widgets*` a agents-services
`/v1/admin/tenants/{id}/planner-widgets*`, igual que `web-channels`.

#### WhatsApp (`owner`)
Números de la cuenta de WhatsApp Business de Stackline (los que ve su token,
`WHATSAPP_ACCESS_TOKEN`), conectados por su `phone_number_id`:
- `GET …/agents/whatsapp/lookup?phoneNumberId=` → `{ phoneNumberId, displayPhoneNumber,
  verifiedName, qualityRating, codeVerificationStatus, status }` consultando a Meta.
  `status`: `available`, `connected` (ya es de esta empresa) o `in_use` (lo atiende otra).
  Meta no lo reconoce → `400` en `phoneNumberId`; sin token → `503 WA_NOT_CONFIGURED`.
- `POST …/agents/whatsapp-channels` `{ phoneNumberId, tenantAgentId? }` → `201` el `GET`.
  Crea (o recupera) el canal `wa:{id}` con `name` = «número · nombre verificado» y lo
  asigna al agente. Si lo atiende otra empresa → `409 WA_IN_USE`.
- `POST …/agents/whatsapp-channels/{channelId}/disconnect` → el `GET`. Deja de
  atenderse; se puede volver a conectar.
- `PUT …/agents/whatsapp-channels/{channelId}/staff-agent` `{ tenantAgentId | null }` → el
  `GET`. El agente que atiende al **personal** de la empresa por ese número: cuando
  escribe un usuario del ERP con su teléfono y «Atenderme por WhatsApp» activos, lo
  atiende este agente con los permisos de ese usuario (el ERP le emite a TINO un token
  corto del usuario). `null` lo quita: el personal se atiende como cliente. Cada canal
  de `channels` trae `staffTenantAgentId`.

#### Herramientas por canal (`owner`)
`PUT /api/platform/companies/{id}/agents/channels/{channelId}/excluded-tools`
`{ audience: "cliente" | "personal" = "cliente", tools: ["tino.sticker", "cotizacion.*"] }` → el `GET`.
Lo que ese canal **no** ofrece del agente que lo atiende, para sus clientes o (en
WhatsApp) para el personal. Reemplaza la lista de esa audiencia; `[]` la vacía. Cada
nombre es una herramienta del catálogo o `prefijo.*` que cubra alguna; desconocida →
`400` en `tools`; máximo 100. Solo quita: lo que el agente no tiene no se agrega. Canal
de otra empresa → `404`. stack-line-services lo reenvía a agents-services
`/v1/admin/tenants/{id}/channels/{channelId}/excluded-tools`.
Cada canal de `channels` trae `excludedTools` (clientes) y `staffExcludedTools`
(personal). Al crear la tabla se sembró lo que antes estaba fijo en el código:
`tino.sticker` solo en WhatsApp; `cotizacion.enviar`, `cotizacion.render` y
`cotizacion.aprobar_diseno` solo en WhatsApp y web.

Aparte de esto, TINO deja de ofrecer en cada turno lo que el ERP negaría a quien
opera (`GET /api/auth/capabilities` del ERP): sin el módulo en el plan, siempre;
sin el permiso del rol, solo si la empresa está en modo `enforce`.

Los mensajes de un número nuevo llegan al mismo webhook si está en la misma
cuenta de WhatsApp Business ya suscrita a la app. El registro integrado de Meta
(cada cliente conecta su propio número) requiere que la app sea Tech Provider:
es una fase posterior (`WhatsAppDialog.jsx` queda para eso).

## Bitácora

Toda escritura (`POST`, `PATCH`) queda registrada con operador, empresa,
acción, antes/después y fecha. Se consulta en una fase posterior.
