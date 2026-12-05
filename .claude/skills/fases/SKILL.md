---
name: fases
description: Flujo de desarrollo por fases con progreso persistente en GitHub. Úsala SIEMPRE al iniciar una sesión en este proyecto, después de un /clear, o cuando el usuario diga "continúa", "sigue", "siguiente fase", "¿dónde nos quedamos?", "retoma" o "estado". Lee docs/PROGRESS.md y git log para saber exactamente en qué tarea se quedó el trabajo, ejecuta la siguiente sin pedir permisos, y deja el progreso commiteado y pusheado.
---

# Skill `fases` — Desarrollo por fases con memoria en GitHub

El contexto de la conversación es desechable. **La fuente de verdad es el repositorio**:

| Archivo | Para qué sirve |
|---|---|
| `docs/PLAN.md` | Plan completo: fases, tareas y criterio de "terminado" de cada una. Casi no cambia. |
| `docs/PROGRESS.md` | Estado vivo: fase actual, tarea actual, qué sigue, decisiones y bloqueos. Se actualiza en cada tarea. |
| `docs/DECISIONS.md` | Respuestas del usuario y decisiones técnicas (el "por qué"). Solo se agrega. |
| `git log` | Historial. Cada tarea = 1 commit con prefijo `fase-N/tarea-M:`. |

Con esto, tras un `/clear` basta leer esos archivos para retomar sin perder nada.

## Reglas de autonomía (autorización total del usuario)

- **Nunca pidas permiso** para compilar, instalar dependencias, correr tests, levantar servidores, usar Docker, ejecutar scripts, crear/borrar archivos del proyecto, hacer commit o push. Hazlo.
- Si un comando falla, diagnostica y corrige tú; no se lo devuelvas al usuario salvo que falte algo que solo él puede dar (una credencial, una cuenta, una decisión de negocio).
- Las dudas se preguntan **todas juntas y al principio** (Fase 0 o al abrir una fase nueva), nunca una a una durante la ejecución. Si surge una duda a mitad de fase: elige el default más razonable, regístralo en `docs/DECISIONS.md` y sigue.
- Cosas que sí requieren confirmación (irreversibles/externas): borrar el repo remoto, `push --force` a `main`, gastar dinero real, enviar mensajes reales a terceros, exponer secretos. Todo lo demás, adelante.

## Al iniciar sesión / después de `/clear` (protocolo de retoma)

1. Lee `docs/PROGRESS.md`, `docs/PLAN.md` y `docs/DECISIONS.md`.
2. Ejecuta `git status`, `git log --oneline -15` y `git fetch` (compara con el remoto). Si hay cambios sin commitear, son trabajo a medias de la tarea marcada como `EN CURSO`: revísalos, termínalos o descártalos con criterio.
3. Si `PROGRESS.md` y el código no coinciden, **manda el código**: corrige `PROGRESS.md`.
4. Di al usuario en 2-3 líneas: "Estamos en Fase N, tarea M. Voy a hacer X." y **empieza de inmediato**. No esperes confirmación.

## Fase 0 — Descubrimiento (solo la primera vez)

1. Lee el manual/brief del proyecto.
2. Haz **todas** las preguntas pendientes en una sola ronda (usa AskUserQuestion, agrupadas). Incluye stack, cuentas externas, repo de GitHub, alcance y prioridades.
3. Guarda las respuestas en `docs/DECISIONS.md`.
4. Escribe `docs/PLAN.md` dividiendo el proyecto en fases pequeñas y verificables (cada fase ≈ una sesión de trabajo, termina con algo que corre).
5. Crea `docs/PROGRESS.md` desde la plantilla de abajo, inicializa git, crea el repo en GitHub con `gh repo create`, haz el primer commit y push.

## Ciclo de cada tarea

1. Marca la tarea `EN CURSO` en `PROGRESS.md` (no hace falta commitear solo por esto).
2. Impleméntala.
3. **Verifica de verdad**: compila/build, lint, tests, y si es UI o API, ejecútala y compruébala. No marques nada como hecho sin evidencia.
4. Actualiza `PROGRESS.md`: tarea → `HECHA`, "Último avance", "Siguiente paso" (concreto: archivo, comando, qué falta).
5. `git add -A && git commit -m "fase-N/tarea-M: <qué se hizo>"` y `git push`. Los commits terminan con la línea de atribución indicada por el sistema.
6. Pasa a la siguiente tarea de la fase.

> Commitea y pushea **después de cada tarea**, no solo al final de la fase. Si la sesión se corta, el repo ya tiene el estado.

## Cierre de fase

1. Verifica el criterio de "terminado" de la fase en `PLAN.md` (corre build + tests + prueba manual/automática del flujo).
2. Marca la fase `COMPLETA` en `PROGRESS.md`, escribe en "Siguiente paso" la primera tarea de la fase siguiente, commit + push, y (si aplica) crea el tag `fase-N`.
3. Dile al usuario: resumen de 3-5 líneas de lo hecho, cómo probarlo, y **"Fase N completa y guardada en GitHub. Puedes hacer `/clear` y escribir `continúa`."**
4. No arranques la fase siguiente en la misma sesión a menos que el usuario lo pida (para mantener el contexto limpio). Si el usuario dice "sigue", continúa sin problema.

## Si el contexto se está llenando a mitad de una fase

Antes de que se compacte: termina o descarta la tarea en curso, actualiza `PROGRESS.md` con el "Siguiente paso" detallado, commit + push, y avisa al usuario que puede hacer `/clear`.

## Plantilla de `docs/PROGRESS.md`

```markdown
# Progreso — <nombre del proyecto>

> Léelo primero tras cualquier /clear. Actualizado en cada tarea.

**Repo:** <url> · **Rama:** main
**Fase actual:** N — <nombre>
**Tarea actual:** N.M — <nombre> · estado: EN CURSO | HECHA

## Siguiente paso (concreto)
<archivo/comando/qué falta exactamente>

## Último avance
<fecha> — <qué se terminó, con commit corto>

## Fases
| # | Fase | Estado |
|---|------|--------|
| 0 | Descubrimiento y plan | COMPLETA |
| 1 | ... | PENDIENTE |

## Tareas de la fase actual
- [x] N.1 ...
- [ ] N.2 ...

## Cómo correr el proyecto
<comandos exactos: install, dev, test, build>

## Bloqueos / pendientes del usuario
<ninguno | lista>
```
