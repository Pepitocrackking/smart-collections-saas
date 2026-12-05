# Manual de Arquitectura y Contexto: Micro-SaaS de Cobranza Inteligente y Recordatorios de Pago

## 1. Contexto del Fundador y Visión del Proyecto
* **Perfil del Desarrollador:** Orlando Guerra, Ingeniero de Sistemas y Desarrollador Full Stack especializado en lógica financiera, automatización de flujos empresariales con n8n, APIs en NestJS/Python y aplicaciones en Next.js + Supabase.
* **Visión Comercial:** Crear un Micro-SaaS B2B orientado a pymes, distribuidoras, agencias y proveedores de servicios que pierden flujo de caja por olvidos en cuentas por cobrar. Este repositorio demostrará a los clientes de la futura agencia la capacidad de automatizar procesos administrativos críticos y conectar interfaces web con mensajería (WhatsApp / Email).
* **Propuesta de Valor:** Automatizar el seguimiento amable y escalonado de facturas pendientes antes y después de su vencimiento, ofreciendo enlaces de reporte de pago (Zelle, Pago Móvil, Transferencia, Stripe) y un tablero de proyección de flujo de caja.

---

## 2. Estrategias de Arquitectura y Automatización
1. **Desacoplamiento de Mensajería mediante n8n / Webhooks:** La aplicación principal gestiona las reglas de vencimiento y estados de factura, pero delega el envío multicanal (WhatsApp Business API / Evolution API / Resend Email) a flujos de **n8n** mediante webhooks firmados. Esto permite personalizar plantillas y canales por cliente sin tocar el código core.
2. **Motor de Reglas Escalonadas (Dunning Schedules):** Cada empresa configura su cadencia de cobranza (ej. *3 días antes del vencimiento: recordatorio preventivo; día 0: aviso de vencimiento; +3 días: seguimiento firme; +7 días: alerta al gerente*).
3. **Portal de Pago sin Fricción (Magic Links):** El mensaje enviado al deudor incluye un enlace único tokenizado (`/pay/:invoice_token`) donde el cliente puede ver el desglose de su factura en USD y Bs, copiar los datos bancarios/Pago Móvil en un clic y subir el comprobante de pago sin necesidad de crear cuenta.
4. **Conciliación Rápida:** El administrador recibe una notificación en tiempo real cuando un cliente reporta un pago y lo aprueba o rechaza con un clic desde el tablero.

---

## 3. Stack Tecnológico Definido
* **Frontend (`apps/web`):** Next.js (App Router), TypeScript, Tailwind CSS, Recharts o Tremor (para gráficas de proyección de flujo de caja y antigüedad de saldos).
* **Backend (`apps/api`):** NestJS + Cron Jobs (`@nestjs/schedule`) para evaluar facturas vencidas diariamente y disparar webhooks hacia n8n.
* **Base de Datos (`Supabase / PostgreSQL`):** Multi-tenant con **RLS** por organización, Storage privado para comprobantes de pago (`payment_receipts`) y Realtime para alertas de cobro.
* **Orquestación (`n8n`):** Workflow exportado en JSON dentro del repositorio (`/workflows/n8n-collection-flow.json`) para que cualquiera pueda desplegar la automatización completa.

---

## 4. Estructura de Carpetas Sugerida
```text
smart-collections-saas/
├── apps/
│   ├── web/                  # Dashboard financiero + Portal público de pago
│   └── api/                  # NestJS (Motor de reglas, cron jobs, webhooks)
├── workflows/
│   └── n8n-collection.json   # Flujo de envío WhatsApp + Email listo para importar
├── supabase/
│   └── migrations/           # Tablas multi-tenant, RLS y buckets de Storage
└── docker-compose.yml
```

---

## 5. Modelo de Datos Base (PostgreSQL / Supabase)
```sql
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  webhook_n8n_url TEXT,
  webhook_secret TEXT,
  payment_methods_info JSONB DEFAULT '{}', -- Datos de Zelle, Pago Móvil, Transferencia
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE debtors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  tax_id TEXT,
  email TEXT,
  whatsapp_phone TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  debtor_id UUID REFERENCES debtors(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  amount_usd NUMERIC(12, 2) NOT NULL,
  exchange_rate_bs NUMERIC(12, 4),
  due_date DATE NOT NULL,
  status TEXT DEFAULT 'pending', -- 'pending' | 'in_review' | 'paid' | 'overdue'
  public_token TEXT UNIQUE NOT NULL,
  reminders_sent_count INT DEFAULT 0,
  last_reminder_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE payment_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID REFERENCES invoices(id) ON DELETE CASCADE,
  method TEXT NOT NULL, -- 'pago_movil' | 'zelle' | 'transferencia' | 'efectivo'
  reference_number TEXT NOT NULL,
  amount_reported NUMERIC(12, 2) NOT NULL,
  receipt_image_path TEXT,
  status TEXT DEFAULT 'pending_approval', -- 'pending_approval' | 'approved' | 'rejected'
  created_at TIMESTAMPTZ DEFAULT now()
);
```

---

## 6. Características Clave para el Portafolio
* **Importación Masiva CSV/Excel:** Permitir subir un listado de cuentas por cobrar exportado desde cualquier ERP (Saint, Odoo, Excel) para activar recordatorios en segundos.
* **Simulador de Envío en Vivo:** Botón en el panel demo para *"Simular ejecución diaria de cobranza"* que muestra exactamente qué mensajes se dispararían hoy y cómo luce el portal de reporte de pago del cliente final.

---

## 7. Preguntas que el Agente debe hacer al Usuario antes de Codificar
1. ¿Quieres incluir en el repositorio el archivo JSON del flujo de **n8n** configurado para WhatsApp (ej. Evolution API / WhatsApp Cloud) y correo electrónico?
2. ¿El portal público de pago del cliente debe soportar cálculo automático en Bolívares según la tasa del día cuando el cliente seleccione **Pago Móvil / Transferencia Nacional**?
3. ¿Deseas integrar una pasarela de pago con tarjeta (como Stripe en modo sandbox) además del formulario de reporte manual de comprobantes (Zelle / Pago Móvil)?
4. ¿Qué métricas principales quieres destacar en el dashboard inicial (ej. Total por cobrar, Cartera vencida +30 días, Tasa de recuperación mensual)?