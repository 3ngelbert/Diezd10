# DIEZD10 — MVP-004.1: INFORME TÉCNICO DE INICIO DE SESIÓN DE USUARIOS EXISTENTES

Fecha: 2026-12-10  
Alcance: Incorporación de inicio de sesión real para usuarios existentes (WhatsApp y correo electrónico) reutilizando la infraestructura activa de Diezd10 en producción (`https://diezd10.vercel.app/`), Supabase Auth, Send SMS Hook, Evolution API y WF22.

---

## 1. Resumen de cambios implementados

### A. Migración SQL incremental (`/supabase_pending/09_inicio_sesion_usuarios_existentes.sql`)
- **No destructiva y sin sobrescribir la corrección `08`**: conserva intactos `api.issue_whatsapp_otp_ticket` (corrección `08`) y `api.confirm_whatsapp_challenge` (contrato de WF22).
- **Tabla `private.whatsapp_auth_challenges`**:
  - Agrega columna `auth_intent text NOT NULL DEFAULT 'signup'` (`CHECK (auth_intent IN ('login', 'signup'))`).
  - Retira `NOT NULL` de `requested_name` y `requested_username` y agrega restricción `d10_challenge_intent_fields` (`auth_intent = 'login' OR (requested_name IS NOT NULL AND requested_username IS NOT NULL)`).
- **Nuevas funciones `api.*` (estrictamente `service_role`)**:
  - `api.begin_whatsapp_challenge_v2(p_phone, p_intent, p_name, p_username, p_token_hash, p_browser_hash)`: inicia desafíos de `'login'` (sin pedir ni guardar nombre/`@usuario`, sin filtrar si el teléfono existe antes de verificar control real del número) o `'signup'`. Conserva `api.begin_whatsapp_challenge` original intacto.
  - `api.get_whatsapp_challenge_meta(p_challenge, p_browser_hash)`: expone `auth_intent` al Gateway durante `/complete`.
  - `api.close_whatsapp_challenge(p_challenge, p_browser_hash)`: marca consumido un desafío confirmado cuando `'login'` rechaza por cuenta inexistente (`ACCOUNT_NOT_FOUND`).
- **Actualización de `api.complete_whatsapp_identity(p_challenge, p_browser_hash, p_auth_user)`**:
  - En `auth_intent = 'login'`: exige que exista perfil verificado (`username IS NOT NULL AND whatsapp_verified_at IS NOT NULL`), conserva UUID, `full_name`, `username`, preferencias y `personal_workspace` intactos, y lanza `'Cuenta no encontrada para inicio de sesión'` si no existe cuenta.
  - En `auth_intent = 'signup'`: si el número ya contaba con perfil verificado, recupera el perfil existente sin duplicarlo ni sobrescribir nombre/`@usuario`.

### B. Gateway API (`/server/gatewayApp.ts`, `/server/supabaseAdmin.ts`)
- **`POST /api/auth/whatsapp/start`**:
  - Acepta `intent: 'login' | 'signup'` (por defecto `'signup'`).
  - En `intent === 'login'`: valida únicamente el número telefónico, invoca `api.begin_whatsapp_challenge_v2` con `p_name = null` y `p_username = null`, y genera el enlace `wa.me/524731000399` con el mensaje:
    ```text
    Hola Diezd10, quiero iniciar sesión en mi cuenta.

    Código de verificación: D10...
    ```
    compatible con la expresión regular de WF22 (`/D10[0-9a-fA-F]{64}(?![0-9a-fA-F])/`).
  - En `intent === 'signup'`: valida nombre, `@usuario` y teléfono, intenta `begin_whatsapp_challenge_v2` y hace fallback a `begin_whatsapp_challenge` si aún no se aplica la migración `09`.
- **`POST /api/auth/whatsapp/complete`**:
  - Consulta `api.get_whatsapp_challenge_meta` para resolver `authIntent` (`'login'` vs `'signup'`).
  - Mantiene intacta la llamada a `api.issue_whatsapp_otp_ticket` (corrección `08`).
  - Invoca `anonClient.auth.signInWithOtp({ phone, options: { shouldCreateUser: authIntent === 'signup' } })`. En modo `'login'`, nunca crea un usuario nuevo en `auth.users`.
  - Si el teléfono verificado por WhatsApp no corresponde a una cuenta existente (`otp_disabled` / `user_not_found` / `422` en `signInWithOtp` o `'Cuenta no encontrada'` en `complete_whatsapp_identity`), cierra el desafío (`api.close_whatsapp_challenge`), revoca cualquier sesión provisional y responde HTTP `404` con código `ACCOUNT_NOT_FOUND`.
- **`/server/supabaseAdmin.ts`**:
  - `mapSupabaseError` traduce `'cuenta no encontrada'` a HTTP `404` `ACCOUNT_NOT_FOUND`.

### C. Frontend de consumidores (`/src/services/visitorAuthService.ts`, `/src/components/mobile/RegistrationGateSheet.tsx`, `/src/components/mobile/MobileSecondaryViews.tsx`, `/src/App.tsx`)
- **Pestañas `Iniciar sesión` y `Registrarse`**:
  - Disponibles en `RegistrationGateSheet` tanto al alcanzar el límite de 3 contenidos (`content-limit`) como en cualquier acceso manual o por interacción (`save`, `comment`, `collaborate`).
- **Acceso permanente desde Perfil y tras cerrar sesión**:
  - `UserProfileTabView` muestra los botones **`Iniciar sesión`** y **`Registrarse`** siempre que el usuario no esté autenticado.
  - `handleSignOutReal` limpia sesión, recarga feed público y ofrece nuevamente **`Iniciar sesión`**.
- **Formulario WhatsApp de `Iniciar sesión`**:
  - Solicita únicamente país (selector con México `+52` por defecto) y número de WhatsApp; omite nombre y `@usuario`.
  - Si el número verificado no tiene cuenta (`ACCOUNT_NOT_FOUND`), muestra el mensaje claro y un botón directo **`Crear cuenta en Registrarse`** conservando el número ingresado.
- **Correo electrónico**:
  - Sincronizado con las pestañas **`Iniciar sesión`** y **`Registrarse`**, con recuperación de contraseña y verificación real en Supabase Auth.

---

## 2. Propiedades de seguridad y privacidad verificadas

1. **Sin enumeración previa de cuentas**: `POST /api/auth/whatsapp/start` en modo `login` nunca revela si un número está registrado antes de que el usuario confirme la posesión real del teléfono enviando el código `D10` por WhatsApp.
2. **Prohibida la creación implícita en inicio de sesión**: `signInWithOtp` usa `shouldCreateUser: false` cuando `authIntent === 'login'` y `api.complete_whatsapp_identity` verifica `c.auth_intent = 'login'` en SQL bajo bloqueo por teléfono.
3. **Sin suplantación ni sobrescritura de identidad**: el inicio de sesión recupera exactamente el `auth.users.id`, `full_name`, `username`, preferencias y `personal_workspace` existentes, sin generar cuentas duplicadas ni alterar el `@usuario` o nombre original.

---

## 3. Pasos previos a producción

1. Ejecutar manualmente **`/supabase_pending/09_inicio_sesion_usuarios_existentes.sql`** en **Supabase SQL Editor** sobre el proyecto actual (con `01`, `03_04`, `05`, `07` y `08` ya instalados).
2. Desplegar este commit en **Vercel** para actualizar tanto el frontend como el Gateway serverless (`api/index.ts`).
3. Ejecutar en producción (`https://diezd10.vercel.app/`) la prueba funcional de inicio de sesión con un teléfono ya registrado, el rechazo `ACCOUNT_NOT_FOUND` con un teléfono no registrado, recarga de página y cierre/reapertura de sesión.
