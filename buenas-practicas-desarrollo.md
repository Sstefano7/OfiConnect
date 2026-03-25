---
trigger: always_on
---

# **1\. Evaluación General**

Las prácticas presentadas son correctas y alineadas con estándares modernos de desarrollo web. Se destacan buenas decisiones como el uso de Clean Code, RLS en Supabase, control de versiones estructurado y enfoque en UX. Sin embargo, se pueden fortalecer con mayor nivel de formalidad, métricas y reglas más estrictas.

# **2\. Arquitectura y Código Limpio**

\- Aplicar SRP estrictamente.    
\- Limitar componentes a máximo 300-400 líneas.  
\- Separar lógica de negocio en hooks o servicios.  
\- Evitar duplicación de código (DRY).

# **3\. Base de Datos y Supabase**

\- RLS obligatorio en todas las tablas.  
\- Definir políticas para SELECT, INSERT, UPDATE y DELETE.  
\- Uso de índices en columnas críticas (user\_id, fechas).  
\- Validaciones a nivel base de datos.  
\- Uso de migraciones para cambios estructurales.

# **4\. Control de Versiones**

\- Uso de ramas main, develop y feature.  
\- Commits pequeños y descriptivos.  
\- Uso de convenciones como Conventional Commits.  
\- Code reviews obligatorios antes de merge.

# **5\. Frontend y UX**

\- Diseño mobile-first obligatorio.  
\- Uso de loaders (spinner/skeleton).  
\- Validación doble (cliente \+ servidor).  
\- Manejo de errores visible para el usuario.  
\- Accesibilidad básica (labels, contraste, navegación teclado).

# **6\. Rendimiento y Seguridad**

\- Lazy loading para rutas.  
\- Uso de variables de entorno (.env).  
\- No exponer claves sensibles.  
\- Minimizar renders innecesarios en React.  
\- Uso de caching cuando sea posible.

# **7\. Mejores Prácticas Adicionales**

\- Testing básico (unitario o integración).  
\- Logging de errores.  
\- Manejo de estados globales (Context o Zustand).  
\- Documentación mínima del código.  
\- Uso de linters (ESLint) y formateadores (Prettier).