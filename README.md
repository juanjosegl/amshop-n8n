# AM Shop · Automatizaciones con n8n

Tres flujos de [n8n](https://n8n.io) conectados a la API de mi tienda [AM Shop](https://ecommerce-frontend-ivory-nu.vercel.app) ([API docs](https://am-shop-backend.onrender.com/api-docs)). Avisan por Telegram a quien administra la tienda y, en el caso de las facturas, usan IA para cargar el stock que llega de los proveedores. Solo consumen la API REST con una cuenta de administrador.

| Flujo | Cuándo corre | Qué hace |
|---|---|---|
| **Facturas de proveedores con IA** | Cuando alguien sube un PDF en el formulario | Una IA local lee la factura, el flujo comprueba las cuentas y busca cada producto en el catálogo. Si todo cuadra, suma el stock y avisa por Telegram. Si no, muestra qué está mal y espera que una persona apruebe. |
| **Alerta diaria de bajo stock** | Todos los días a las 8:00 (hora de Colombia) | Inicia sesión en la API, pide las variantes con 5 unidades o menos y manda un solo mensaje con la lista. Si no hay ninguna, no manda nada. |
| **Aviso de pedidos nuevos** | Cada 15 minutos | Trae los pedidos y avisa cada pedido nuevo con cliente, total, estado y productos. Recuerda el último pedido avisado para no repetir avisos ni perder pedidos si una ejecución se retrasa. |

## Facturas de proveedores con IA

Cuando llega mercancía, alguien tiene que pasar la factura del proveedor al inventario a mano, línea por línea. Este flujo lo hace solo: se sube el PDF y el stock queda sumado, con la factura como motivo en el historial de inventario de AM Shop.

```mermaid
flowchart LR
    F[Formulario<br/>sube el PDF] --> L
    subgraph L[Subflujo: leer factura con IA]
        direction LR
        T[Extraer texto<br/>del PDF] --> P[Preparar petición<br/>con esquema JSON] --> IA[LLM local<br/>Ollama] --> N[Normalizar<br/>montos y códigos]
    end
    L --> C[Catálogo<br/>GET /products] --> V{Validar y<br/>emparejar}
    V -- todo cuadra --> M[POST /inventory/movements<br/>una entrada por línea]
    V -- algo no cuadra --> R[Página de revisión<br/>aprobar o rechazar] -- aprobada --> M
    V -- ya cargada --> D[Aviso: no se suma dos veces]
    M --> TG[Resumen por Telegram] --> FIN[Resultado en el formulario]
```

**La IA lee, las reglas deciden.** El modelo solo transcribe la factura a un JSON con esquema fijo. Las decisiones las toma código probado:

- **Las cuentas tienen que dar.** Cantidad × precio de cada línea, la suma de las líneas contra el subtotal, y subtotal + IVA contra el total. Si la IA lee mal un número, casi siempre alguna cuenta deja de dar y la factura pasa a revisión en vez de sumar stock de más.
- **Cada línea tiene que existir en el catálogo por su código (SKU).** Si una línea no trae código, el flujo propone el producto cuyas palabras (producto, color y talla) aparecen en la descripción, pero solo si hay una única mejor opción. Una persona lo confirma.
- **Los montos se convierten con código, no con la IA.** El modelo copia `$ 1.250.000` o `1,250,000.00` tal cual y un nodo Code los convierte. Los modelos pequeños se equivocan con los separadores de miles.
- **Una factura no suma stock dos veces.** La clave es el NIT del proveedor + el número de factura.
- **Si un movimiento falla**, el flujo sigue con los demás y el resumen dice cuáles hay que sumar a mano. La factura queda marcada para que volver a subirla no duplique lo que sí entró.
- **El PDF es un dato, no una instrucción.** El texto de la factura se escapa antes de mostrarlo en la página de revisión.

**Página de revisión** de `pacifico-2.pdf`, una factura sin códigos: el flujo propone el producto de cada línea y espera la aprobación.

![Página de revisión de una factura sin códigos](docs/revision-factura.jpg)

**Aviso que llegó a Telegram** después de aprobarla (prueba local):

```
📦 Factura AP-0090 de Accesorios Pacífico

Sumé 27 unidades en 2 variante(s):
• +12 ACC-MOC-UNI-GRI · Mochila Urbana Impermeable (Gris / Única)
• +15 ACC-GOR-UNI-NEG · Gorra Snapback (Negro / Única)

La revisó y aprobó una persona en el formulario.
```

### Evaluación

`eval/` tiene 20 facturas de tres proveedores ficticios con formatos distintos: códigos en tabla con montos colombianos, montos en formato inglés con fecha de vencimiento como distractor, y líneas en texto libre sin código ni IVA. Cinco traen trampas a propósito: productos y tallas que no existen en el catálogo, y un subtotal mal sumado por el proveedor. `esperado.json` tiene los datos correctos de cada una.

`node eval/evaluar.mjs` pasa las 20 por el flujo real y compara campo por campo. Resultados con `qwen2.5:7b` en CPU, sin GPU ([detalle por factura](eval/RESULTADOS.md)):

| Métrica | Resultado |
|---|---|
| Campos leídos correctamente | **336 de 340 (98,8 %)** |
| Decisión correcta (aplicar sola o pedir revisión) | **18 de 20** |
| Facturas con errores que sumaron stock sin revisión | **0** |
| Productos propuestos para líneas sin código, correctos | 7 de 7 |
| Tiempo promedio por factura | 91 s |

Las 2 decisiones fallidas fueron de más cuidado, no de menos: facturas correctas que pidieron revisión porque la IA leyó mal una cantidad y las cuentas dejaron de dar. Decirle al modelo que la talla no es la cantidad subió los campos de 96,5 % a 98,8 % y las decisiones de 16 a 18. Antes probé `qwen2.5:3b`: fue más rápido, pero se equivocaba en códigos y cantidades en casi todas las facturas.

## Detalles de diseño

- La API corre en el plan gratis de Render, que tarda hasta 60 s en despertar. Por eso las peticiones HTTP tienen 90 s de espera y 3 reintentos.
- La URL, la cuenta, el chat y el modelo de IA se leen de variables de entorno (`.env`): no hay credenciales dentro de los flujos.
- La IA corre en local con [Ollama](https://ollama.com), gratis y sin mandar las facturas a terceros. La llamada usa la API compatible con OpenAI, así que cambiar a otro proveedor es cambiar `LLM_BASE_URL`, `LLM_MODEL` y `LLM_API_KEY`.
- La lógica de los nodos Code tiene 16 pruebas automáticas con datos falsos: `node --test test/code-nodes.test.mjs`. GitHub Actions las corre en cada push.

## Cómo correrlo

Necesitas Docker. Para las facturas, unos 6 GB libres de RAM para el modelo.

**1. Configura las variables**

```bash
cp .env.example .env
```

Llena `AMSHOP_ADMIN_EMAIL` y `AMSHOP_ADMIN_PASSWORD` con una cuenta de administrador de AM Shop.

**2. Crea el bot de Telegram**

1. En Telegram, habla con **@BotFather**, envía `/newbot` y guarda el token que te da.
2. Escríbele cualquier mensaje a tu bot nuevo.
3. Abre `https://api.telegram.org/bot<TOKEN>/getUpdates` en el navegador y copia el número de `"chat":{"id": ...}` en `TELEGRAM_CHAT_ID` dentro de `.env`.

**3. Levanta n8n y Ollama, descarga el modelo e importa los flujos**

```bash
docker compose up -d
docker exec amshop-ollama ollama pull qwen2.5:7b
docker exec amshop-n8n n8n import:workflow --separate --input=/workflows
```

**4. Conecta Telegram y publica los flujos**

1. Abre http://localhost:5678 y crea tu usuario local.
2. En cada flujo, entra al nodo **Avisar por Telegram** y crea la credencial con el token del bot.
3. Publica cada flujo con el botón **Publish** (arriba a la derecha). Publica primero **Leer factura con IA**, porque el flujo de facturas lo llama.

**5. Carga una factura**

Abre http://localhost:5678/form/factura-proveedor y sube un PDF; hay 20 de prueba en `eval/facturas/`. Por ejemplo, `nevado-1.pdf` se aplica sola y `pacifico-2.pdf` pide revisión. En CPU, leerla tarda alrededor de un minuto.

> En Git Bash, antepón `MSYS_NO_PATHCONV=1` a los comandos `docker exec` para que no cambie la ruta `/workflows`.
>
> El formulario suma stock: no lo expongas a internet sin activar la autenticación básica del nodo **Formulario: cargar factura**.

**Evaluación:** con n8n y la API corriendo, `node eval/generar-facturas.mjs` regenera los PDF y `node eval/evaluar.mjs` escribe `eval/RESULTADOS.md`. No toca el inventario.

## Stack

n8n (self-hosted) · Ollama (qwen2.5) · Docker Compose · API REST con JWT · Telegram Bot API · JavaScript · node:test
