# AM Shop · Automatizaciones con n8n

Dos flujos de [n8n](https://n8n.io) que se conectan a la API de mi tienda [AM Shop](https://ecommerce-frontend-ivory-nu.vercel.app) ([API docs](https://am-shop-backend.onrender.com/api-docs)) y avisan por Telegram a quien administra la tienda. No modifican la tienda: solo consumen su API REST con una cuenta de administrador.

| Flujo | Cuándo corre | Qué hace |
|---|---|---|
| **Alerta diaria de bajo stock** | Todos los días a las 8:00 (hora de Colombia) | Inicia sesión en la API, pide las variantes con 5 unidades o menos y manda un solo mensaje con la lista. Si no hay ninguna, no manda nada. |
| **Aviso de pedidos nuevos** | Cada 15 minutos | Trae los pedidos y avisa cada pedido nuevo con cliente, total, estado y productos. Recuerda el último pedido avisado para no repetir avisos ni perder pedidos si una ejecución se retrasa. |

![Flujo de alerta de bajo stock en n8n](docs/flujo-bajo-stock.png)

```
Schedule ─► POST /auth/login ─► GET /inventory/low-stock ─► Code: armar mensaje ─► Telegram
Schedule ─► POST /auth/login ─► GET /orders ─────────────► Code: filtrar nuevos ─► Telegram
```

**Mensajes reales de una prueba** (API de AM Shop en local con datos de prueba):

```
⚠️ AM Shop: 2 variante(s) con bajo stock

• Tenis Running Performance (Negro / 40): 4 unid. · SKU TEN-RUN-40-NEG
• Chaqueta Bomber Ligera (Azul / L): 4 unid. · SKU CHA-BOM-L-AZU
```

```
🛒 Nuevo pedido #e161f7e1
Cliente: Laura Prueba (cliente2.n8n@example.test)
Total: $540.000
Estado: PENDING

• 3 × Chaqueta Bomber Ligera · $180.000
```

**Detalles de diseño**
- La API corre en el plan gratis de Render, que tarda hasta 60 s en despertar. Por eso las peticiones HTTP tienen 90 s de espera y 3 reintentos.
- La URL, la cuenta y el chat se leen de variables de entorno (`.env`): no hay credenciales dentro de los flujos.
- La lógica de los nodos Code tiene pruebas automáticas con datos falsos: `node --test test/code-nodes.test.mjs`.

## Cómo correrlo

Necesitas Docker.

**1. Configura las variables**

```bash
cp .env.example .env
```

Llena `AMSHOP_ADMIN_EMAIL` y `AMSHOP_ADMIN_PASSWORD` con una cuenta de administrador de AM Shop.

**2. Crea el bot de Telegram**

1. En Telegram, habla con **@BotFather**, envía `/newbot` y guarda el token que te da.
2. Escríbele cualquier mensaje a tu bot nuevo.
3. Abre `https://api.telegram.org/bot<TOKEN>/getUpdates` en el navegador y copia el número de `"chat":{"id": ...}` en `TELEGRAM_CHAT_ID` dentro de `.env`.

**3. Levanta n8n e importa los flujos**

```bash
docker compose up -d
docker exec amshop-n8n n8n import:workflow --separate --input=/workflows
```

**4. Conecta Telegram y actívalos**

1. Abre http://localhost:5678 y crea tu usuario local.
2. Abre cada flujo, entra al nodo **Avisar por Telegram** y crea la credencial con el token del bot.
3. Prueba con el disparador **Probar ahora** (o **Execute workflow**) y, si llega el mensaje, actívalo con el botón **Publish** (arriba a la derecha).

> En Git Bash, antepón `MSYS_NO_PATHCONV=1` al comando `docker exec` para que no cambie la ruta `/workflows`.

## Stack

n8n (self-hosted) · Docker Compose · API REST con JWT · Telegram Bot API · JavaScript
