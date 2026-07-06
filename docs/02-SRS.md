# SRS - Especificación de Requisitos de Software

**Proyecto:** Tessia - Asistente de Voz Local  
**Versión:** 1.2  
**Fecha:** Julio 2026  
**Estado:** MVP 1 completado

---

## 1. Introducción

### 1.1 Objetivo General

Especificar completamente los requisitos funcionales, no funcionales, reglas de negocio e interfaces para un asistente de IA basado en voz que funciona completamente en local con máxima privacidad.

### 1.2 Alcance

Este documento cubre MVP 1-3 (primeras 8 semanas de desarrollo). MVPs posteriores se especificarán en documentos separados.

### 1.3 Definiciones

- **STT:** Speech-to-Text (audio → texto)
- **TTS:** Text-to-Speech (texto → audio)
- **LLM:** Large Language Model (modelo de IA)
- **E2E:** End-to-End (flujo completo)
- **MVP:** Minimum Viable Product (versión mínima funcional)

---

## 2. Requisitos Funcionales (MVP 1-3)

### RF-001: Captura de Audio

**Descripción:** El sistema debe capturar audio del micrófono en tiempo real

**Requisitos:**

- Capturar a 16kHz, mono, PCM 16-bit
- Soporte múltiples dispositivos de entrada
- Detección automática de silencio con WebRTC VAD (modo 0-3)
- Pre-roll de 400ms para no perder fonemas iniciales
- Timeout 30 segundos máximo por comando; 30s en modo conversación

**Criterios de Aceptación:**

- [x] Audio se captura sin ruido excesivo
- [x] Sistema detecta cuando para de hablar
- [ ] Maneja error si micrófono desconectado

---

### RF-001b: Detección de Wake Word (Vosk)

**Descripción:** El sistema debe escuchar pasivamente y activarse solo al detectar "Tessia"

**Requisitos:**

- Usar Vosk con modelo español (`vosk-model-small-es-0.42`)
- Vocabulario completo (sin gramática restringida) para mayor precisión
- Variantes aceptadas: "orión", "orion", "orin", "aurión", "o rion"
- Modo conversación: permanece activo 30s después de la primera interacción
- Palabras de salida: "bye", "adiós", "hasta luego", "salir"

**Criterios de Aceptación:**

- [x] Activa con "Tessia" en condiciones normales
- [x] Permanece en modo conversación tras el primer comando
- [x] Se desactiva con palabra de salida

---

### RF-002: Transcripción de Audio (Whisper)

**Descripción:** Convertir audio capturado a texto usando Whisper

**Requisitos:**

- Usar `faster-whisper` (Python) con modelo configurable (`small` por defecto)
- Cómputo en CPU con cuantización `int8`
- Soporte español (forzado)
- Precisión ≥ 95% en español
- Latencia < 3 segundos

**Criterios de Aceptación:**

- [x] Transcribe correctamente "abre Apple Music"
- [x] Maneja acentos y variantes españolas
- [ ] Detecta idioma automáticamente (actualmente forzado a español)

---

### RF-003: Procesamiento con LLM (Ollama)

**Descripción:** Procesar comando con LLM local via Ollama

**Requisitos:**

- Conectar a Ollama `localhost:11434`
- Modelo configurable via `.env` (`OLLAMA_MODEL`)
- Detección de intención → JSON `{ action, params }`
- Generación de respuesta natural en español
- Context window de 10 mensajes anteriores

**Criterios de Aceptación:**

- [x] Responde preguntas naturalmente
- [x] Entiende intención de comandos
- [x] Latencia < 2s (GPU) o < 5s (CPU)

---

### RF-004: Síntesis de Voz (ElevenLabs + Kokoro fallback)

**Descripción:** Convertir respuesta a audio reproducible

**Requisitos:**

- TTS primario: ElevenLabs (nube), configurable via `.env` (`ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, default voz Rachel)
- Fallback automático a `kokoro` (Python, local) si ElevenLabs no está configurado o falla
- Voz de Kokoro configurable via `.env` (`KOKORO_PY_VOICE`, default `ef_dora`)
- Velocidad de Kokoro configurable (`KOKORO_SPEED`)
- Reproducción automática en parlantes a 24kHz
- Normalización de audio con `sox` si disponible

**Criterios de Aceptación:**

- [x] Genera audio desde texto (ElevenLabs)
- [x] Cae a Kokoro automáticamente si ElevenLabs falla o no hay API key
- [x] Se reproduce sin lag
- [x] Audible y comprensible

---

### RF-004b: Consulta de Clima

**Descripción:** Informar el clima actual o pronóstico de días futuros

**Requisitos:**

- Acciones: `get_weather` (clima actual) y `get_forecast` (pronóstico por día)
- Fuente de datos: wttr.in (gratis, sin API key)
- Parámetro `city` opcional (default: ciudad configurada del usuario)
- Parámetro `day` opcional en `get_forecast` (hoy, mañana, pasado mañana)
- Respuesta incluye condición, temperatura mín/máx y probabilidad de lluvia

**Criterios de Aceptación:**

- [x] "¿Cómo está el clima?" responde con condición y temperatura actuales
- [x] "¿Cómo va a estar el clima mañana en Guadalajara?" responde pronóstico de esa ciudad y día
- [x] Sin ciudad especificada, usa la ciudad por defecto

---

### RF-005: Ejecución de Comandos

**Descripción:** Ejecutar acciones basadas en intención detectada

**Requisitos:**

- 29 acciones implementadas: abrir apps, volumen, captura de pantalla, búsqueda web, YouTube, fecha/hora, batería, bloquear pantalla, música (play/stop/next/previous/canción/artista/playlist/track actual), clima (actual y pronóstico)
- Ejecutar comandos del sistema via `execFile` (nunca `exec` para evitar injection)
- Búsqueda en internet y apertura de URLs

**Requisitos Seguridad:**

- Validar comando antes de ejecutar
- Whitelist estática en `commandWhitelist.ts`
- Sanitización de parámetros con `sanitizeParam` antes de ejecución
- No ejecutar comandos peligrosos (rm -rf)
- Auditar cada ejecución en log

**Criterios de Aceptación:**

- [x] "abre Apple Music" abre Apple Music
- [x] "reproduce música" funciona
- [x] Comandos peligrosos rechazados
- [x] Log de acciones completo

---

### RF-006: Persistencia de Datos

**Descripción:** Guardar conversaciones e historial

**Requisitos:**

- PostgreSQL local
- Guardar: usuario, mensaje, respuesta, timestamp
- Limpiar datos >30 días
- Queries < 100ms

**Criterios de Aceptación:**

- [x] Datos persisten entre sesiones
- [x] Historial consultable
- [x] BD privada en disco local

---

### RF-007: Multi-usuario (MVP 3)

**Descripción:** Identificar quién habla por voz

**Requisitos:**

- Speaker identification vía audio
- Precisión ≥ 80%
- Fallback a manual si falla
- Enrollment de nuevos usuarios

**Criterios de Aceptación:**

- [ ] Identifica usuarios registrados
- [ ] Rechaza usuarios desconocidos
- [ ] Enrollment toma < 1 minuto

---

### RF-008: Sistema de Permisos (MVP 3)

**Descripción:** Controlar qué puede hacer cada usuario

**Requisitos:**

- Roles: Admin, User, Child
- Permisos: eliminar, ejecutar, abrir apps
- Aplicar antes de ejecutar

**Matriz de Permisos:**

```
Acción          | Admin | User | Child
----------------|-------|------|-------
Abrir apps      | Todas | Sel. | Música
Ejecutar shell  | ✓     | ✗    | ✗
Eliminar files  | ✓     | ✗    | ✗
Tiempo máx      | 300s  | 300s | 60s
```

**Criterios de Aceptación:**

- [ ] Papá puede abrir todas las apps
- [ ] Niño solo puede abrir Apple Music
- [ ] Permisos se aplican correctamente

---

### RF-009: Memoria Persistente (MVP 4)

**Descripción:** Recordar preferencias y datos del usuario

**Requisitos:**

- Guardar preferencias (café sin azúcar)
- Guardar rutinas (trabajo 9-5)
- Pasar contexto al LLM
- TTL por tipo de memoria

**Criterios de Aceptación:**

- [ ] Usuario dice preferencia una vez
- [ ] Sistema la recuerda después
- [ ] LLM usa contexto en respuestas

---

## 3. Requisitos No Funcionales

### RNF-001: Performance

| Métrica    | MVP 1 | MVP 3 | Target |
| ---------- | ----- | ----- | ------ |
| STT        | <3s   | <2s   | <2s    |
| LLM        | <3s   | <2s   | <2s    |
| TTS        | <2s   | <1s   | <1s    |
| Speaker ID | N/A   | <3s   | <2s    |
| E2E Total  | <8s   | <5s   | <5s    |

### RNF-002: Disponibilidad

- MVP 1-2: 99% (desarrollo local)
- MVP 3+: 99% (máquina dedicada)
- Recovery: Automático (restart app)

### RNF-003: Seguridad

- Validación de input 100%
- Encriptación en reposo (futuro)
- Audit logs completos
- Whitelist de comandos

### RNF-004: Privacidad

- 100% offline si se usa Kokoro (faster-whisper, Ollama, Kokoro local)
- ElevenLabs (TTS por defecto) es un servicio en la nube OPCIONAL; el texto de la respuesta se envía a su API — desactivarlo cae automáticamente a Kokoro local
- BD en disco local (PostgreSQL)
- Datos NUNCA a terceros sin consentimiento explícito
- Fallback a Claude API es OPCIONAL

### RNF-005: Escalabilidad

- MVP 1: 1 usuario
- MVP 3: 5-10 usuarios simultáneos
- MVP 5: Multi-dispositivo

### RNF-006: Compatibilidad

- macOS 10.13+
- Windows 10/11 (WSL2)
- Ubuntu 18.04+
- Debian 10+

---

## 4. Reglas de Negocio

### RB-001: Privacidad Radical

**Declaración:** Todos los datos permanecen en el dispositivo del usuario

- Ningún dato enviado a servidores (excepto Claude API optional)
- Usuario tiene control total
- Opción borrar todo con un click

### RB-002: Costo Cero MVP 1-3

**Declaración:** MVP 1-3 completamente gratis

- faster-whisper: Gratis (open source)
- Ollama: Gratis (open source)
- Kokoro: Gratis (open source, fallback de TTS)
- ElevenLabs: Plan gratuito con límite mensual (TTS primario opcional; sin él, $0 con Kokoro)
- wttr.in (clima): Gratis, sin API key
- Vosk: Gratis (open source)
- PostgreSQL: Gratis
- Node.js / Python: Gratis

### RB-003: Whitelist de Comandos

**Declaración:** Solo ejecutar comandos explícitamente permitidos

- Validar comando antes de ejecutar
- Usuario agrega comandos a whitelist
- Comandos peligrosos nunca se ejecutan
- Cada ejecución registrada

### RB-004: Multi-usuario Seguro

**Declaración:** Cada usuario tiene su espacio privado

- Speaker ID como primer factor
- Permisos por rol
- Historial separado por usuario
- Datos no compartidos entre usuarios

### RB-005: Modelo Dual de IA

**Declaración:** Qwen para lo normal, Claude para lo complejo

- Qwen 3.5 9B: Conversación diaria, comandos
- Claude Code: Tareas de programación
- Fallback automático si API falla
- Control completo del usuario

### RB-006: Escalabilidad a Familia

**Declaración:** Tessia funciona para 1 persona, pero está diseñado para familia

- Multi-usuario desde MVP 3
- Permisos por rol
- Privacidad individual
- Control parental opcional

---

## 5. Objetivo del Sistema

### Objetivo Principal

Crear un asistente de IA por voz que sea:

- Inteligente (entiende contexto)
- Privado (datos en local)
- Rápido (respuestas <5s)
- Confiable (uptime 99%)
- Extensible (fácil agregar features)

### Objetivo Secundario

Demostrar que es posible tener un asistente tan bueno como Siri/Alexa pero completamente privado y bajo tu control.

---

## 6. Interfaz del Sistema

### 6.1 Interfaz de Voz (Principal)

```
Usuario habla:
  ↓
"Tessia, abre Apple Music"
  ↓
Sistema responde:
  "Abriendo Apple Music"
  ↓
Apple Music se abre
```

### 6.2 Interfaz Web (Dashboard)

#### Endpoints REST

```
POST   /api/voice/chat         - Procesar transcripción y ejecutar comando
GET    /api/history            - Historial paginado
DELETE /api/history/clear      - Limpiar todo el historial
DELETE /api/history/:id        - Eliminar mensaje específico
GET    /api/settings           - Obtener configuración
PATCH  /api/settings           - Actualizar configuración
GET    /api/health             - Health check (servidor + Ollama)
```

#### WebSocket (Futuro MVP 2)

```
WS /ws
  - Streaming de procesamiento
  - Real-time updates
  - Bidireccional
```

### 6.3 Interfaz de Base de Datos

#### Tablas Principales

```
users
├─ id, name, role, voice_profile, created_at

messages
├─ id, user_id, role, content, action, created_at

settings
├─ id, user_id, language, volume, timeout

memory (MVP 4)
├─ user_id, category, content, confidence
```

### 6.4 Interfaz de Configuración

```
CONFIGURACIÓN
├─ Volumen entrada/salida
├─ Sensibilidad micrófono
├─ Palabra clave activación
├─ Idioma
├─ Permisos por usuario
└─ Whitelist de comandos
```

---

## 7. Información Requerida

### Información que el Sistema Debe Conocer

- Usuario actual (speaker ID)
- Preferencias del usuario
- Historial de comandos
- Contexto de conversación
- Rutinas y hábitos

### Información que NO debe Conocer

- Datos bancarios
- Passwords/credenciales
- Documentos sensibles
- Historial web (a menos que usuario lo pida)

---

## 8. Criterios de Aceptación por MVP

### MVP 1: Backend Base ✅

- [x] Puedo hablar y escucho respuesta
- [x] Ejecuta 20+ comandos simples (29 implementados)
- [x] Funciona offline (Vosk, Whisper, Ollama, Kokoro locales); ElevenLabs es un TTS en la nube opcional con fallback automático a Kokoro
- [x] BD guarda historial
- [x] 80%+ tests pasando (72/72, 100%)

### MVP 2: Voz Completa (sin frontend — ver docs/06-ROADMAP.md)

- [ ] Streaming de respuestas (WebSocket, token a token)
- [ ] WebSocket funciona
- [ ] OpenWakeWord reemplaza a Vosk para wake word
- [ ] Silero VAD reemplaza a WebRTC VAD
- [ ] Cliente Python modularizado (`wakeword.py`, `vad.py`, `stt.py`, `tts.py`, etc.)
- [ ] Tests con `pytest` para el cliente Python
- [ ] Conversación fluida

### MVP 3: Multi-usuario

- [ ] 5+ usuarios registrados
- [ ] Speaker ID > 85% precisión
- [ ] Permisos funcionan
- [ ] Audit logs completos

---

## 9. Restricciones y Supuestos

### Restricciones Técnicas

- Node.js 18+
- PostgreSQL 14+
- Ollama debe correr
- Micrófono + parlantes

### Supuestos

- Usuario tiene 8GB+ RAM
- Usuario entiende instalación npm
- Ambiente de red local seguro

---

**Siguiente documento:** 03-ARQUITECTURA.md
