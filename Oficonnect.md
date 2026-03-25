Esta es una adaptación de tu **Especificación de Requerimientos de Software (ERS)** para una plataforma de conexión entre clientes y prestadores de oficios (como plomeros, electricistas, etc.), manteniendo el enfoque técnico en **Supabase** y la agilidad que planteabas.

---

# **Especificación de Requerimientos de Software (ERS)**

**Proyecto:** Plataforma de Servicios "OfiConnect"

## **1\. Introducción**

El propósito de este documento es definir las especificaciones funcionales y no funcionales para el desarrollo de una aplicación web/móvil que permita a los usuarios localizar, contactar y contratar prestadores de oficios de forma urgente y basada en la geolocalización.

## **2\. Descripción General**

La aplicación conectará a dos tipos de usuarios: **Clientes** (quienes necesitan un servicio) y **Prestadores** (profesionales del oficio). El sistema priorizará la cercanía geográfica y la disponibilidad inmediata para resolver emergencias del hogar o comercio.

## **3\. Reglas de Negocio**

* **Validación de Identidad:** Un prestador debe completar su perfil técnico para ser visible en las búsquedas.  
* **Geolocalización Activa:** Las búsquedas de "urgencia" solo mostrarán prestadores que tengan su ubicación activa y estén dentro de un radio de $X$ km.  
* **Sistema de Reseñas:** Solo los usuarios que hayan contactado efectivamente a un prestador podrán calificarlo.  
* **Estado de Disponibilidad:** Los prestadores pueden alternar entre "Disponible" y "Ocupado".  
* **Contacto Directo:** El sistema facilita el enlace inicial, pero la negociación del presupuesto es externa (o vía chat interno).

## **4\. Requerimientos Funcionales**

* **RF-01: Autenticación Multi-perfil:** Registro y login mediante Supabase Auth (Correo, Google) diferenciando entre Cliente y Prestador.  
* **RF-02: Búsqueda por Categoría:** Filtros por oficio (Plomería, Electricidad, Gasista, etc.).  
* **RF-03: Geolocalización en Tiempo Real:** Visualización de prestadores cercanos en un mapa o lista ordenada por distancia.  
* **RF-04: Perfil del Prestador:** Visualización de experiencia, fotos de trabajos anteriores, zona de cobertura y calificación promedio.  
* **RF-05: Solicitud de Emergencia:** Botón de "Necesito un \[Oficio\] ahora" que notifica a los prestadores activos más cercanos.  
* **RF-06: Sistema de Valoraciones:** Publicación de comentarios y puntuación (1-5 estrellas).  
* **RF-07: Chat Interno:** Mensajería en tiempo real para coordinar visitas y enviar fotos del problema.

## **5\. Requerimientos No Funcionales**

* **RNF-01: Mobile First:** Interfaz optimizada para dispositivos móviles (PWA o Responsive).  
* **RNF-02: Seguridad de Datos (RLS):** Uso de *Row Level Security* en Supabase para que los datos de contacto solo sean visibles tras una solicitud aceptada.  
* **RNF-03: Tiempo de Respuesta:** Los resultados de búsqueda geográfica deben cargar en menos de 1.5 segundos.  
* **RNF-04: Integración de Mapas:** Uso de API de Mapas (Mapbox o Google Maps) para el renderizado de ubicaciones.

## **6\. Modelo de Datos (Esquema Sugerido)**

**Tabla profiles:**

* id (PK, references auth.users)  
* full\_name  
* avatar\_url  
* user\_type (enum: 'client', 'provider')

**Tabla providers\_details:**

* id (PK, references profiles)  
* category\_id (FK)  
* description  
* is\_available (boolean)  
* last\_location (geography/point)

**Tabla categories:**

* id (PK)  
* name (ej: 'Plomería')  
* icon\_url

**Tabla reviews:**

* id (PK)  
* client\_id (FK)  
* provider\_id (FK)  
* rating (int)  
* comment

## **7\. Casos de Uso**

**Actor:** Cliente

**Caso:** Buscar plomero urgente

**Flujo:** 1\. El cliente ingresa a la app.

2\. Selecciona la categoría "Plomería".

3\. El sistema detecta la ubicación del cliente.

4\. Se muestra una lista de plomeros disponibles en un radio de 5km.

5\. El cliente selecciona uno y presiona "Contactar".

**Postcondición:** Se abre un canal de chat o se revela el teléfono de contacto.

## **8\. Manejo de Errores**

* **GPS Desactivado:** El sistema debe solicitar permisos o permitir búsqueda manual por código postal/dirección.  
* **Sin Prestadores en la Zona:** Mostrar mensaje de "Fuera de área de cobertura" y sugerir prestadores en zonas aledañas.  
* **Error de Auth:** Notificar si el correo ya está registrado o si las credenciales son incorrectas.

