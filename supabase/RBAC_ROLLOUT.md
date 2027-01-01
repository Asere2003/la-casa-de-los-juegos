# RBAC: aplicación controlada en Supabase de desarrollo

Estos archivos están preparados, no ejecutados. No usar la plantilla manual como migración automática.

## Orden exacto

1. Verificar en desarrollo las migraciones previas hasta `20261228000000`, el trigger `protect_profile_role` activo, las políticas admin actuales, los propietarios y `EXECUTE` de las cuatro funciones internas, los `GRANT` de tablas y los roles existentes. Confirmar una copia recuperable. La primera migración solo sustituye un `profiles_role_check` con la definición antigua reconocida; ante otra definición o políticas `Owners...` ya presentes se detiene y revierte. No repetirla sin comprobar el registro de migraciones.
2. Aplicar `20261229000000_rbac_owner_compatibility.sql`. Comprobar que los administradores existentes siguen usando productos, stock, pedidos y el historial; que `staff`, `user` y anónimo no obtienen acceso; y que un cliente no puede escribir `profiles.role`.
3. Seleccionar manualmente una cuenta `admin` existente, activa y verificada para propietario y un administrador responsable. Revisar sus UUID. Ejecutar **solo con autorización** la plantilla `assign_initial_owner.manual.sql.txt` en el SQL Editor de desarrollo, sustituyendo ambos NULL. La transacción registra el cambio en `admin_change_log`. Registrar por separado la identidad del operador del SQL Editor: `actor_id` representa al administrador responsable, no identifica automáticamente al operador SQL. Confirmar inicio de sesión y acceso operativo del nuevo `owner`.
4. Preparar y desplegar de forma coordinada el ajuste mínimo de Next.js: `users.manageRoles` solo para `owner`; bloquear para `admin` la ruta de usuarios y la acción `cambiarRolUsuario`; ocultar la opción de cambio de rol a `admin`; presentar `protected_owner`. La interfaz solo ofrecerá `admin`, `staff` y `user` como destinos. Mantener el resto de capacidades de `admin`. Coordinar este despliegue con el paso siguiente para evitar una ventana con interfaz y RPC desalineadas.
5. Aplicar `20261230000000_rbac_owner_role_changes.sql` en desarrollo. Su preflight exige un `owner` activo. Validar la matriz completa antes de promover a otro entorno.

## Pruebas que requieren Supabase de desarrollo

- `owner`: operaciones actuales de productos, stock, pedidos, galería e historial; cambio auditado entre `admin`, `staff` y `user`. Intentar promover a `owner`, degradarse o degradar a otro `owner`, tanto desde la interfaz como por RPC directa: todo rechazado sin nueva fila de auditoría.
- `admin`: operaciones administrativas actuales, incluida la lectura del historial; cambio de rol por RPC directa denegado tras el paso 5.
- `staff`, `user`, anónimo: RPC administrativas, cambios de rol y escrituras directas de `profiles.role` denegados. Las funciones propias del cliente conservan su comportamiento.
- Crear perfil como `authenticated` con rol `owner`, `admin` o `staff`: rechazado. Crear como `user`: conforme a las políticas existentes. Intentar UPDATE directo de rol: rechazado.
- Con una sesión emitida antes de suspender o eliminar una cuenta privilegiada, las RPC de producto y roles deben denegarla; las acciones de servidor también deben denegarla. Una suspensión vencida no debe bloquear a un administrador activo.
- Dos cambios simultáneos de rol del mismo usuario con el mismo rol esperado: uno confirma y audita; el otro devuelve `conflict`. Dos promociones concurrentes quedan serializadas por el bloqueo transaccional.
- Forzar en un entorno desechable el fallo de inserción en `admin_change_log`: el cambio de rol o producto debe revertirse. No usar productos o cuentas reales para estas pruebas.
- Comparar `pg_get_userbyid(proowner)`, `prosecdef`, `proconfig`, `proacl`, políticas RLS, `has_table_privilege` y privilegios sobre el esquema interno antes y después. Confirmar que `auth.uid()` en RPC procede del JWT autenticado y no de `service_role` ni de un parámetro.

## Recuperación y rollback

- Si falla cualquiera de las migraciones, su `BEGIN`/`COMMIT` revierte todos sus cambios; corregir el motivo antes de reintentar. No eliminar filas de `admin_change_log`.
- Si el propietario pierde acceso, detener cambios de rol y usar acceso administrativo a la BD con verificación de identidad y autorización fuera de banda. Reparar la cuenta o usar `transfer_owner.manual.sql.txt` con UUID verificados para transferir el rol en una transacción auditada; registrar además el operador SQL. La RPC nunca asigna ni retira `owner`.
- Para volver al modelo anterior, asegurar primero al menos un `admin` activo y una vía de recuperación. Si ya hay `owner` o `staff`, reasignar esos perfiles de forma controlada y auditada a `admin` o `user` antes de reinstalar el CHECK antiguo. Restaurar la función de roles de `20261228000000`, las funciones de producto de `20261227000000` y `20261226000000`, quitar únicamente las tres políticas `Owners...`, restaurar la función anterior `protect_profile_role` y el CHECK original si existía. Restaurar el código Next.js compatible con dos roles en la misma ventana de mantenimiento. Conservar íntegro `admin_change_log`.

No se ejecutaron SQL, migraciones ni pruebas de base de datos al preparar estos archivos.

La comprobación de cuenta activa añadida a las RPC auditadas no sustituye una revisión de las políticas RLS antiguas: estas todavía pueden autorizar acceso directo a tablas a un `admin` con JWT no vencido. Esa verificación de permisos efectivos requiere PostgreSQL de desarrollo y queda pendiente antes de promover el cambio fuera de desarrollo.
