# (M-1)ompi FullStack test - NovaGear Store — Checkout de Pago con Tarjeta de Crédito

### Developer : Daniel Alberto Bernal
### Telefono : +57 3106194086

Aplicación full-stack de comercio electrónico enfocada en un flujo completo de compra y pago con tarjeta de crédito (5 pasos) integrado con una **pasarela de pagos externa en modo Sandbox**, con diseño **mobile-first** (referencia mínima **iPhone SE 2020 — 375 × 667 px**), resiliencia ante recargas del navegador (`F5`), arquitectura limpia en Backend y despliegue como infraestructura como código en **AWS CDK**.

> **Despliegue en vivo (AWS `us-east-2`):**
> - **Aplicación Web (CloudFront HTTPS):** https://d2a1x887n4luf9.cloudfront.net
> - **API REST (API Gateway + Lambda HTTPS):** https://oawu0wl0a1.execute-api.us-east-2.amazonaws.com/api
> - **Documentación Swagger Pública:** https://oawu0wl0a1.execute-api.us-east-2.amazonaws.com/api/docs
> - **Colección de Postman:** [`docs/postman_collection.json`](docs/postman_collection.json)

---

## 1. Resumen del Proyecto y Arquitectura

El monorepo está organizado en cuatro bloques principales:

```text
.
├── backend/        # API REST: NestJS 11 + TypeScript + Arquitectura Hexagonal + ROP + Prisma + PostgreSQL
├── frontend/       # SPA: React 18 + TypeScript + Vite + Redux Toolkit + Atomic Design + BEM + Storybook 8
├── infra/          # IaC: AWS CDK v2 (TypeScript) — RDS PostgreSQL, Lambda + API Gateway, S3 + CloudFront OAC
├── docs/           # Plan maestro, ADRs, especificaciones SDD, colección Postman y reportes de auditoría/E2E
├── scripts/        # Orquestación local (dev-local.sh), empaquetado Lambda, despliegue AWS y runner E2E
└── docker-compose.yml  # PostgreSQL 16 local para desarrollo
```

### Frontend SPA (`frontend/`)
- **Stack:** React 18, TypeScript estricto, Vite 6, **Redux Toolkit** (arquitectura Flux), **Tailwind CSS** (tokens y base) + metodología **BEM** (`bloque__elemento--modificador`) con Flexbox y CSS Grid.
- **Atomic Design + Storybook:** jerarquía estricta (`atoms/`, `molecules/`, `organisms/`, `templates/`, `pages/`) documentada con historias interactivas en **Storybook 8** (incluyendo preset de viewport móvil `375×667`).
- **Experiencia localizada para Colombia (Español):**
  - Interfaz completa en español con placeholders instructivos (sin datos ficticios en inputs).
  - Validación en tiempo real de tarjetas (**Luhn**, fecha de expiración `MM/AA`, CVC, titular) y detección automática de franquicia **Visa** y **MasterCard** con logotipos SVG.
  - Campo de teléfono con prefijo fijo **`+57`** (concatenación automática `+57` + número local), selector desplegable con los **33 departamentos de Colombia** (`32` departamentos + `Bogotá D.C.`) y país preseleccionado y bloqueado en **Colombia**.
  - Resumen de pago implementado con patrón **Material Backdrop** (`PaymentSummaryBackdrop`) y aceptación de términos fijada sobre los botones de acción del modal.
- **Resiliencia ante recarga (`F5`):**
  - Estado no sensible (`selectedProductId`, `quantity`, paso actual, borrador de entrega guardado incrementalmente `onBlur`, resumen enmascarado de tarjeta y referencia de transacción activa) persistido en `localStorage` con clave versionada (`checkout_app_state_v1`).
  - Token opaco de un solo uso (`tok_...`) emitido directamente por la pasarela al confirmar el Paso 2, almacenado temporalmente en `sessionStorage` por pestaña con TTL de 15 minutos (`checkout_card_token_v1`), permitiendo recargar en el Paso 3 y pagar en un clic sin almacenar jamás PAN ni CVC.

### Backend REST API (`backend/`)
- **Stack:** NestJS 11, TypeScript estricto, **PostgreSQL 16** y **Prisma ORM v6**.
- **Arquitectura Hexagonal (Puertos y Adaptadores):** aislamiento estricto entre `domain/` (entidades, value objects y errores de dominio), `application/` (11 casos de uso y puertos de entrada/salida) e `infrastructure/` (controladores HTTP delgados, repositorios Prisma y adaptador HTTP hacia la pasarela de pagos), protegido automáticamente por reglas ESLint (`no-restricted-imports`).
- **Railway Oriented Programming (ROP):** todos los casos de uso encadenan resultados explícitos `Result<T, E>` (`ok` / `err`) mapeados de forma centralizada a códigos HTTP semánticos (`200`, `201`, `400`, `401`, `404`, `409`, `502`).
- **Integridad de precios e inventario:**
  - Cálculo autoritativo en el servidor usando enteros en centavos de **COP** (`BigInt`): `total = (precioUnitario × cantidad) + tarifaBase + tarifaEnvio`.
  - Firma de integridad **SHA-256** generada en el Backend (`reference + totalInCents + "COP" + integritySecret`).
  - Descuento atómico condicional de stock (`stock >= quantity`) + actualización de `Transaction` + creación del registro de `Delivery` dentro de una única transacción `Prisma.$transaction`, previniendo sobreventa y cobros duplicados.
  - Canal de confirmación síncrono con polling acotado, sincronización bajo demanda (`GET /api/transactions/:id`) y webhook asíncrono verificado con `crypto.timingSafeEqual` (`POST /api/webhooks/payment`).

#### Diagrama de Arquitectura Hexagonal (Ports & Adapters + ROP)

```mermaid
flowchart LR
    subgraph EXT_IN["Clientes y Eventos Externos"]
        SPA["Frontend SPA (React + Redux)"]
        WH_SRC["Webhook Pasarela (POST /api/webhooks/payment)"]
        SWAGGER["Swagger UI (/api/docs) y Postman"]
    end

    subgraph INFRA_IN["Adaptadores de Entrada (infrastructure/http)"]
        GUARD["Helmet OWASP + ValidationPipe + Throttler"]
        CTRL["Controladores REST Delgados (Products, Transactions, Customers, Deliveries, Webhooks, Health)"]
        MAPPER["unwrapResultOrThrow (ROP Result a HTTP)"]
    end

    subgraph CORE["Nucleo Hexagonal (Aislado por ESLint no-restricted-imports)"]
        subgraph APP["Capa de Aplicacion (application/)"]
            UC["11 Casos de Uso ROP (CreateTransaction, ProcessPayment, HandlePaymentWebhook, Queries)"]
            PORTS["Puertos de Salida (RepositoryPorts, SettlementPort, PaymentGatewayPort, CheckoutConfigPort)"]
        end
        subgraph DOM["Capa de Dominio (domain/)"]
            ENT["Entidades y Value Objects (Product, Customer, Transaction, Delivery, MoneyCents, ShippingAddress)"]
            ERR["Errores de Dominio y Maquina de Estados (Result ok/err)"]
        end
    end

    subgraph INFRA_OUT["Adaptadores de Salida (infrastructure/)"]
        PRISMA["Prisma Repositories y PrismaSettlementAdapter ($transaction atomico)"]
        GW_ADAPT["PaymentGatewayHttpAdapter (SHA-256 Integridad + timingSafeEqual)"]
    end

    subgraph EXT_OUT["Sistemas Externos"]
        PG[("PostgreSQL 16 (RDS TLS / Docker)")]
        GW_EXT["Pasarela de Pagos Externa (Sandbox API v1)"]
    end

    SPA --> GUARD
    WH_SRC --> GUARD
    SWAGGER --> GUARD
    GUARD --> CTRL
    CTRL --> UC
    UC --> MAPPER
    MAPPER -. "200/201/400/401/404/409/502" .-> CTRL

    UC --> ENT
    UC --> ERR
    UC --> PORTS

    PORTS --> PRISMA
    PORTS --> GW_ADAPT

    PRISMA --> PG
    GW_ADAPT --> GW_EXT
```

### Infraestructura como Código en AWS (`infra/`)
- Provisionada con **AWS CDK v2 (TypeScript)** y **AWS CloudFormation** en la región **`us-east-2` (US East — Ohio)** a través de 3 stacks desacoplados:
  - **`CheckoutDatabaseStack-prod`:** Amazon RDS PostgreSQL 16 (`db.t4g.micro`, almacenamiento cifrado, `rds.force_ssl=1` obligatorio, credenciales administradas en AWS Secrets Manager).
  - **`CheckoutBackendStack-prod`:** AWS Lambda (Node.js 22 `x86_64` con adaptador NestJS Serverless, sin costo de NAT Gateway) + Amazon API Gateway HTTP API (HTTPS) + CloudWatch Logs.
  - **`CheckoutFrontendStack-prod`:** Bucket S3 privado + distribución Amazon CloudFront con Origin Access Control (OAC), redirección HTTPS, fallback SPA y política de cabeceras de seguridad OWASP.

#### Diagrama de Despliegue en AWS (`us-east-2`)

```mermaid
flowchart TB
    USER["Usuario Final (Navegador Movil / Escritorio)"]
    GW_EXT["Pasarela de Pagos Externa (Sandbox API v1 HTTPS)"]

    subgraph AWS_GLOBAL["AWS Edge Global (HTTPS + OWASP Headers)"]
        CF["Amazon CloudFront (HTTPS, Cabeceras OWASP, Fallback SPA 403/404 -> index.html)"]
    end

    subgraph AWS_REGION["AWS Region us-east-2 (Stacks CDK / CloudFormation)"]
        subgraph FE_STACK["CheckoutFrontendStack-prod"]
            S3[("Amazon S3 Bucket Privado (SPA dist/, SSE-S3 AES256, Acceso solo via OAC)")]
        end

        subgraph BE_STACK["CheckoutBackendStack-prod"]
            APIGW["Amazon API Gateway (HTTP API v2 HTTPS, /api y /api/docs)"]
            LAMBDA["AWS Lambda (Node.js 22 x86_64, NestJS + Prisma Linux Engine, 118 MB)"]
            CW["Amazon CloudWatch Logs (Trazas y metricas de ejecucion)"]
            IAM["AWS IAM (Execution Role de minimo privilegio)"]
        end

        subgraph DB_STACK["CheckoutDatabaseStack-prod"]
            SM["AWS Secrets Manager (Credenciales DB generadas y cifradas)"]
            RDS[("Amazon RDS PostgreSQL 16 (db.t4g.micro, Storage cifrado, rds.force_ssl=1)")]
        end
    end

    USER -- "1. GET SPA (HTTPS)" --> CF
    CF -- "Origin Access Control (OAC)" --> S3

    USER -- "2. Tokenizacion directa (Public Key, sin pasar por Backend)" --> GW_EXT
    USER -- "3. API REST /api/* (HTTPS + CORS bloqueado a CloudFront)" --> APIGW
    GW_EXT -. "4. Webhook asincrono (POST /api/webhooks/payment + SHA-256)" .-> APIGW

    APIGW --> LAMBDA
    LAMBDA -- "5. Cobro y consulta (Private Key + firma SHA-256)" --> GW_EXT
    LAMBDA -- "6. SQL parametrizado via Prisma (sslmode=require)" --> RDS
    LAMBDA -. "Resuelve DATABASE_URL segura" .-> SM
    LAMBDA -. "Logs estructurados" .-> CW
    IAM -. "Permisos de ejecucion y lectura de secretos" .-> LAMBDA
```

#### Servicios AWS utilizados y cómo funcionan en el proyecto

| Servicio AWS | Stack / Capa | Rol y funcionamiento |
| :--- | :--- | :--- |
| **AWS CDK v2 + CloudFormation** | `infra/` | Define toda la infraestructura en TypeScript versionado, sintetiza plantillas deterministas y despliega/actualiza los 3 stacks de forma reproducible (`./scripts/deploy-aws.sh`). |
| **Amazon S3 (Privado)** | `CheckoutFrontendStack-prod` | Almacena el bundle estático compilado de React/Vite (`frontend/dist/`) con bloqueo total de acceso público y cifrado en reposo (`AES256`). |
| **Amazon CloudFront + OAC** | `CheckoutFrontendStack-prod` | Distribuye la SPA globalmente por HTTPS (`https://d2a1x887n4luf9.cloudfront.net`), autentica las lecturas privadas contra S3 mediante **Origin Access Control (OAC)**, inyecta cabeceras OWASP (`HSTS`, `CSP`, `X-Frame-Options`, `nosniff`, `Referrer-Policy`) y redirige errores `403`/`404` a `/index.html` para soporte SPA. |
| **Amazon API Gateway (HTTP API v2)** | `CheckoutBackendStack-prod` | Expone la API REST (`/api/*`) y Swagger público (`/api/docs`) bajo HTTPS administrado, enrutando cada solicitud al handler serverless de NestJS. |
| **AWS Lambda (Node.js 22 `x86_64`)** | `CheckoutBackendStack-prod` | Ejecuta el Backend NestJS + Prisma bajo demanda (`118 MB` tras poda verificada del bundle). Opera fuera de VPC para salida HTTPS directa hacia la pasarela externa con **$0 de NAT Gateway**, conectándose a RDS exclusivamente sobre TLS (`sslmode=require`) y con `CORS_ALLOWED_ORIGINS` bloqueado al dominio exacto de CloudFront. |
| **Amazon RDS PostgreSQL 16** | `CheckoutDatabaseStack-prod` | Base de datos relacional administrada (`db.t4g.micro`) con almacenamiento cifrado y parámetro `rds.force_ssl=1` que rechaza cualquier conexión sin TLS. Persiste productos, clientes, transacciones y envíos con transacciones atómicas ACID. |
| **AWS Secrets Manager** | `CheckoutDatabaseStack-prod` | Genera, almacena y cifra las credenciales de PostgreSQL (`checkout/prod/db-credentials`), evitando contraseñas hardcodeadas en código o archivos de despliegue. |
| **AWS IAM y CloudWatch Logs** | `CheckoutBackendStack-prod` | IAM otorga roles de servicio de mínimo privilegio a Lambda y CDK (lectura de secretos y escritura de logs); CloudWatch centraliza registros y diagnóstico de invocaciones en tiempo real. |

> **Nota sobre seguridad de red y optimización de costos (VPC común vs. ejercicio de evaluación):**  
> En un escenario de producción real, el acercamiento recomendado por seguridad es desplegar **AWS Lambda** y **Amazon RDS** dentro de una **VPC común en subredes privadas aisladas** (bloqueando todo acceso público a la base de datos) junto con un **NAT Gateway** / VPC Endpoints para la comunicación saliente hacia la pasarela de pagos. Dado que mantener un NAT Gateway conlleva costos fijos continuos en AWS y este repositorio corresponde a un ejercicio técnico no remunerado de validación de habilidades en modo Sandbox, se optó conscientemente por el enfoque actual para reducir costos, compensando el aislamiento de red con **TLS obligatorio (`rds.force_ssl=1` / `sslmode=require`)**, cifrado en reposo y credenciales gestionadas en **AWS Secrets Manager**.

---

## 2. Flujo de Compra Resiliente (5 Pasos)

1. **Paso 1 — Catálogo de productos:** muestra los 5 productos precargados con inventario en vivo, precios en COP, selector de cantidad acotado al stock disponible y botón **Pagar con tarjeta de crédito** (deshabilitado cuando está agotado).
2. **Paso 2 — Modal de tarjeta de crédito y envío:** captura y valida en tiempo real tarjeta Visa/MasterCard y datos de envío en Colombia. Al confirmar, el navegador tokeniza la tarjeta directamente contra la pasarela usando únicamente la **llave pública** y descarta de inmediato PAN y CVC.
3. **Paso 3 — Resumen de pago (Backdrop):** desglose claro en COP (valor del producto, tarifa base, tarifa de envío y total a pagar) con botón **Pagar ahora** resiliente a recargas (`F5`).
4. **Paso 4 — Procesamiento y liquidación atómica:** el Backend crea la transacción en estado `PENDING`, firma y ejecuta el cobro en Sandbox, resuelve el estado final (`APPROVED`, `DECLINED`, `ERROR` o `VOIDED`) y, si es aprobada, descuenta el stock y asigna el envío (`Delivery`) atómicamente.
5. **Paso 5 — Retorno al catálogo:** presenta el resultado final con referencia y código de seguimiento (si aplica) y regresa a la tienda refrescando el inventario en tiempo real.

```mermaid
sequenceDiagram
    actor Usuario
    participant FE as Frontend SPA (React + Redux)
    participant ST as Storage Navegador (localStorage + sessionStorage)
    participant GW as Pasarela de Pagos (Sandbox API v1)
    participant BE as Backend API (NestJS + Prisma)

    Note over FE,BE: Paso 1 — Catálogo y tokens legales de aceptación
    FE->>BE: GET /api/products & GET /api/transactions/config
    BE->>GW: GET /v1/merchants/{publicKey}
    GW-->>BE: presigned_acceptance + presigned_personal_data_auth
    BE-->>FE: Productos + tarifas COP + acceptanceToken y enlaces legales

    Note over Usuario,GW: Paso 2 — Modal de tarjeta y envío (Tokenización temprana)
    Usuario->>FE: Completa tarjeta, datos de envío (Colombia) y acepta términos
    FE->>ST: localStorage: guarda borrador de envío onBlur (cero PAN/CVC)
    Usuario->>FE: Clic en "Continuar al resumen"
    FE->>GW: POST /v1/tokens/cards (Public Key + PAN/CVC/Vencimiento)
    GW-->>FE: cardToken opaco ("tok_..."), franquicia, últimos 4 dígitos
    FE->>FE: Descarta PAN/CVC inmediatamente en memoria
    FE->>ST: sessionStorage: guarda cardToken (TTL 15 min) + localStorage: paso PAYMENT_SUMMARY

    Note over Usuario,ST: Paso 3 — Resumen Material Backdrop (Resiliente a F5)
    FE-->>Usuario: Desglose en COP (Producto + Tarifa base + Envío = Total)

    Note over Usuario,BE: Paso 4 — Transacción autoritativa, firma SHA-256 y liquidación atómica
    Usuario->>FE: Clic en "Pagar ahora"
    FE->>BE: POST /api/transactions (productId, qty, customer, shippingAddress)
    BE-->>FE: 201 Created (transactionId, reference, PENDING, totales COP)
    FE->>BE: POST /api/transactions/:id/pay (cardToken, acceptanceToken, installments)
    FE->>ST: Limpia cardToken de un solo uso y acceptanceToken en finally
    BE->>BE: Calcula SHA-256(reference + totalCents + "COP" + integritySecret)
    BE->>GW: POST /v1/transactions (Private Key + cardToken + firma + cuotas)
    GW-->>BE: gatewayTransactionId (PENDING / APPROVED / DECLINED)
    loop Polling acotado mientras esté PENDING
        BE->>GW: GET /v1/transactions/{gatewayTransactionId}
        GW-->>BE: Estado final (APPROVED / DECLINED / ERROR / VOIDED)
    end
    alt APPROVED
        BE->>BE: Prisma $transaction: actualiza Transaction + descuenta stock atómico + crea Delivery
    else DECLINED / ERROR / VOIDED
        BE->>BE: Actualiza estado y mensaje de pasarela (stock intacto)
    end
    BE-->>FE: 200 OK (transacción final + envío si fue aprobada)

    Note over GW,BE: Canal asíncrono de respaldo — Webhook verificado
    GW--)BE: POST /api/webhooks/payment (evento + X-Event-Checksum)
    BE->>BE: Verifica SHA-256 con timingSafeEqual y liquida de forma idempotente
    BE--)GW: 200 OK

    Note over Usuario,FE: Paso 5 — Estado final y retorno con inventario actualizado
    FE-->>Usuario: Muestra comprobante -> Clic en "Volver a la tienda" -> Recarga stock en vivo
```

### Galería de Pantallas (Escritorio `1280×800` y Móvil iPhone SE `375×667`)

#### Paso 1 — Catálogo de Productos e Inventario en Vivo

| Escritorio (`1280×800`) | Móvil iPhone SE (`375×667`) |
| :---: | :---: |
| <img src="docs/screenshots/01-catalogo-desktop.png" alt="Paso 1 - Catálogo de productos en escritorio" width="560" /> | <img src="docs/screenshots/01-catalogo-mobile.png" alt="Paso 1 - Catálogo de productos en móvil 375x667" width="220" /> |

#### Paso 2 — Modal de Tarjeta de Crédito y Envío (Colombia `+57`, 33 Departamentos, Términos Fijos)

| Escritorio (`1280×800`) | Móvil iPhone SE (`375×667`) |
| :---: | :---: |
| <img src="docs/screenshots/02-modal-tarjeta-envio-desktop.png" alt="Paso 2 - Modal de tarjeta y envío en escritorio" width="560" /> | <img src="docs/screenshots/02-modal-tarjeta-envio-mobile.png" alt="Paso 2 - Modal de tarjeta y envío en móvil 375x667" width="220" /> |

#### Paso 3 — Resumen de Pago (Material Backdrop Resiliente a Recarga `F5`)

| Escritorio (`1280×800`) | Móvil iPhone SE (`375×667`) |
| :---: | :---: |
| <img src="docs/screenshots/03-resumen-backdrop-desktop.png" alt="Paso 3 - Resumen de pago Material Backdrop en escritorio" width="560" /> | <img src="docs/screenshots/03-resumen-backdrop-mobile.png" alt="Paso 3 - Resumen de pago Material Backdrop en móvil 375x667" width="220" /> |

#### Pasos 4 y 5 — Resultado Final: Pago Aprobado (`APROBADO` + Envío `ASIGNADO`)

| Escritorio (`1280×800`) | Móvil iPhone SE (`375×667`) |
| :---: | :---: |
| <img src="docs/screenshots/04-pago-aprobado-desktop.png" alt="Paso 4 y 5 - Pago aprobado con envío asignado en escritorio" width="560" /> | <img src="docs/screenshots/04-pago-aprobado-mobile.png" alt="Paso 4 y 5 - Pago aprobado con envío asignado en móvil 375x667" width="220" /> |

#### Pasos 4 y 5 — Resultado Final: Pago Rechazado (`RECHAZADO`, Inventario sin Cambios)

<p align="center">
  <img src="docs/screenshots/05-pago-rechazado-desktop.png" alt="Paso 4 y 5 - Pago rechazado en Sandbox sin descuento de stock" width="640" />
</p>

---

## 3. Diseño del Modelo de Datos (PostgreSQL + Prisma)

El esquema relacional definido en [`backend/prisma/schema.prisma`](backend/prisma/schema.prisma) modela cuatro entidades principales con claves foráneas `ON DELETE RESTRICT`, índices de consulta y valores monetarios almacenados en centavos COP (`BIGINT`) para evitar errores de punto flotante:

```mermaid
erDiagram
    PRODUCTS ||--o{ TRANSACTIONS : "se compra en"
    PRODUCTS ||--o{ DELIVERIES : "se despacha en"
    CUSTOMERS ||--o{ TRANSACTIONS : "realiza"
    CUSTOMERS ||--o{ DELIVERIES : "recibe"
    TRANSACTIONS ||--o| DELIVERIES : "genera al aprobarse"

    PRODUCTS {
        uuid id PK
        varchar sku UK
        varchar name
        text description
        bigint price_in_cents
        varchar image_url
        int stock
        timestamp created_at
        timestamp updated_at
    }

    CUSTOMERS {
        uuid id PK
        varchar full_name
        varchar email UK
        varchar phone
        timestamp created_at
        timestamp updated_at
    }

    TRANSACTIONS {
        uuid id PK
        varchar reference UK
        uuid product_id FK
        uuid customer_id FK
        int quantity
        bigint product_amount_in_cents
        bigint base_fee_in_cents
        bigint delivery_fee_in_cents
        bigint total_amount_in_cents
        varchar currency
        enum status "PENDING | APPROVED | DECLINED | ERROR | VOIDED"
        varchar gateway_transaction_id UK
        varchar gateway_status_message
        enum card_brand "VISA | MASTERCARD"
        varchar card_last_four
        int installments
        varchar shipping_address
        varchar shipping_city
        varchar shipping_region
        varchar shipping_postal_code
        timestamp created_at
        timestamp updated_at
    }

    DELIVERIES {
        uuid id PK
        uuid transaction_id FK "única 1:1"
        uuid customer_id FK
        uuid product_id FK
        int quantity
        varchar address
        varchar city
        varchar region
        varchar postal_code
        enum status "ASSIGNED | IN_TRANSIT | DELIVERED"
        varchar tracking_code UK
        timestamp created_at
        timestamp updated_at
    }
```

---

## 4. Documentación de API (Swagger y Colección Postman)

- **Swagger / OpenAPI Público (AWS):** https://oawu0wl0a1.execute-api.us-east-2.amazonaws.com/api/docs
- **Especificación OpenAPI JSON:** https://oawu0wl0a1.execute-api.us-east-2.amazonaws.com/api/docs-json
- **Colección de Postman:** [`docs/postman_collection.json`](docs/postman_collection.json)

### Resumen de Endpoints REST (`/api`)

| Método | Ruta | Descripción | Códigos HTTP |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Estado del servicio y conectividad TLS con PostgreSQL | `200`, `503` |
| `GET` | `/api/products` | Lista los productos con stock en vivo y tarifas vigentes (COP) | `200` |
| `GET` | `/api/products/:id` | Detalle y stock actual de un producto | `200`, `404` |
| `GET` | `/api/customers` | Lista clientes (filtro opcional `?email=`) | `200` |
| `GET` | `/api/customers/:id` | Detalle de cliente con historial | `200`, `404` |
| `GET` | `/api/transactions/config` | Tarifas autoritativas y tokens legales de aceptación de la pasarela | `200`, `502` |
| `POST` | `/api/transactions` | Valida stock, registra cliente y crea transacción `PENDING` con totales COP | `201`, `400`, `404`, `409` |
| `POST` | `/api/transactions/:id/pay` | Valida transición, firma SHA-256, cobra en Sandbox y liquida stock/envío | `200`, `400`, `404`, `409`, `502` |
| `GET` | `/api/transactions/:id` | Consulta estado (sincroniza con la pasarela si sigue `PENDING`) | `200`, `404` |
| `GET` | `/api/deliveries` | Lista envíos asignados (filtros `?customerId=` o `?transactionId=`) | `200` |
| `GET` | `/api/deliveries/:id` | Detalle de envío y código de seguimiento | `200`, `404` |
| `POST` | `/api/webhooks/payment` | Recibe eventos asíncronos verificando checksum SHA-256 | `200`, `400`, `401` |

---

## 5. Seguridad y Controles OWASP

- **Protección de datos sensibles de tarjeta:** el número de tarjeta (PAN) y el CVC se tokenizan directamente desde el navegador hacia la pasarela externa con la llave pública; **nunca** llegan al Backend ni se almacenan en Redux, `localStorage`, `sessionStorage`, logs o PostgreSQL.
- **Secretos aislados:** las llaves privadas (`PAYMENT_GATEWAY_PRIVATE_KEY`, `PAYMENT_GATEWAY_INTEGRITY_SECRET`, `PAYMENT_GATEWAY_EVENTS_SECRET`) existen exclusivamente en variables de entorno del Backend / AWS Secrets Manager y nunca se versionan en Git.
- **Cabeceras HTTP OWASP (Helmet + CloudFront):** `Strict-Transport-Security` (`max-age=31536000; includeSubDomains; preload`), `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin` y `Cross-Origin-Resource-Policy: same-origin`.
- **Validación y prevención de abuso:** `ValidationPipe` global (`whitelist: true`, `forbidNonWhitelisted: true`), consultas parametrizadas con Prisma ORM, CORS estricto por lista blanca y rate limiting (`@nestjs/throttler`) en los endpoints de checkout.
- **Auditoría completa:** ver [`docs/security-audit-report.md`](docs/security-audit-report.md) (0 menciones de marca externa en archivos e historial Git, 0 secretos filtrados).

---

## 6. Resultados de Pruebas Unitarias y Cobertura (Jest > 80%)

Todas las suites se ejecutan con **Jest** en local y en **GitHub Actions CI** (`.github/workflows/ci.yml`), superando ampliamente el umbral obligatorio del **80%** en todas las métricas:

| Módulo | Suites | Tests | Statements | Branches | Functions | Lines | Comando |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Backend (`backend/`)** | 17 / 17 | 77 / 77 | **96.24%** | **82.89%** | **98.86%** | **96.12%** | `cd backend && npm run test:cov` |
| **Frontend (`frontend/`)** | 12 / 12 | 60 / 60 | **98.38%** | **95.38%** | **100.00%** | **98.35%** | `cd frontend && npm run test:cov` |
| **Infraestructura (`infra/`)** | 1 / 1 | 4 / 4 | CDK Assertions | — | — | — | `cd infra && npm test` |
| **Total automatizado** | **30 / 30** | **141 / 141** | **> 96%** | **> 82%** | **> 98%** | **> 96%** | — |

Adicionalmente, el flujo completo contra la pasarela Sandbox en vivo y el Backend desplegado en AWS (`us-east-2`) fue verificado con `scripts/verify-e2e-sandbox.mjs` (**6/6 pruebas E2E aprobadas**: salud + cabeceras OWASP, Swagger, catálogo + tokens legales, compra `APPROVED` con descuento atómico de stock y `Delivery`, compra `DECLINED` sin afectar stock y guardia `409 Conflict` ante pagos duplicados). Evidencia detallada en [`docs/e2e-verification-report.md`](docs/e2e-verification-report.md).

---

## 7. Despliegue en AWS (`us-east-2`)

| Componente | Stack CDK | Estado | URL / Detalle |
| :--- | :--- | :---: | :--- |
| **Base de datos PostgreSQL 16 (TLS)** | `CheckoutDatabaseStack-prod` | Activo | Amazon RDS `db.t4g.micro` (`us-east-2`), migrado y precargado con 5 productos COP |
| **Backend API REST (Lambda + HTTP API)** | `CheckoutBackendStack-prod` | Activo | https://oawu0wl0a1.execute-api.us-east-2.amazonaws.com/api |
| **Documentación Swagger Pública** | `CheckoutBackendStack-prod` | Activo | https://oawu0wl0a1.execute-api.us-east-2.amazonaws.com/api/docs |
| **Health Check API + BD** | `CheckoutBackendStack-prod` | Activo | https://oawu0wl0a1.execute-api.us-east-2.amazonaws.com/api/health |
| **Frontend SPA (S3 + CloudFront OAC)** | `CheckoutFrontendStack-prod` | Activo | https://d2a1x887n4luf9.cloudfront.net *(HTTPS obligatorio, cabeceras OWASP, fallback SPA y CORS del Backend bloqueado exactamente a este origen)* |

### Tarjetas de Prueba (Ambiente Sandbox)

Para probar el flujo completo de pago directamente en la aplicación desplegada (sin cobros reales), usa cualquiera de las siguientes tarjetas de prueba con una fecha futura (ej. `12/29`) y cualquier CVC de 3 dígitos (ej. `123`):

| Número de tarjeta | Franquicia | Resultado esperado en Sandbox |
| :--- | :---: | :--- |
| `4242 4242 4242 4242` | **Visa** | **APROBADO (`APPROVED`)** — descuenta inventario atómicamente y genera registro de envío (`ASIGNADO`) |
| `4111 1111 1111 1111` | **Visa** | **RECHAZADO (`DECLINED`)** — muestra motivo de rechazo y mantiene el inventario intacto |

---

## 8. Instalación y Ejecución Local

### Prerrequisitos
- **Node.js 22** (ver `.nvmrc`) y **npm 10+**
- **Docker** y **Docker Compose** (para PostgreSQL 16 local)
- Credenciales de **Sandbox** de la pasarela de pagos externa

### Configuración de variables de entorno

Copia los archivos de ejemplo y completa tus llaves de Sandbox (nunca subas `.env` a Git):

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

- `backend/.env`: configura `DATABASE_URL` (puerto local `5433`), `PAYMENT_GATEWAY_BASE_URL`, `PAYMENT_GATEWAY_PUBLIC_KEY`, `PAYMENT_GATEWAY_PRIVATE_KEY`, `PAYMENT_GATEWAY_EVENTS_SECRET` y `PAYMENT_GATEWAY_INTEGRITY_SECRET`.
- `frontend/.env`: configura únicamente `VITE_API_BASE_URL=http://localhost:3000/api`, `VITE_PAYMENT_GATEWAY_BASE_URL` y `VITE_PAYMENT_GATEWAY_PUBLIC_KEY`.

### Arranque rápido en un comando

```bash
./scripts/dev-local.sh
```

Este script levanta PostgreSQL 16 en Docker (`127.0.0.1:5433`), ejecuta migraciones y seed de Prisma automáticamente, inicia el Backend NestJS (`http://localhost:3000/api`, Swagger en `http://localhost:3000/api/docs`) y levanta el Frontend Vite (`http://localhost:5173`).

### Comandos útiles adicionales

```bash
# Ejecutar Storybook (incluye viewport móvil iPhone SE 375x667)
cd frontend && npm run storybook

# Ejecutar pruebas unitarias con cobertura
cd backend && npm run test:cov
cd frontend && npm run test:cov
cd infra && npm test

# Verificación E2E contra local (requiere ./scripts/dev-local.sh activo)
node scripts/verify-e2e-sandbox.mjs --api-base http://localhost:3000/api

# Verificación E2E contra AWS (requiere confirmación explícita)
node scripts/verify-e2e-sandbox.mjs \
  --api-base https://oawu0wl0a1.execute-api.us-east-2.amazonaws.com/api \
  --confirm-live

# Desplegar infraestructura completa en AWS (CDK)
cp infra/.env.example infra/.env   # completar variables
./scripts/deploy-aws.sh
```

---

## 9. Documentación Técnica Adicional

- [`docs/plan.md`](docs/plan.md) — Plan maestro de arquitectura e hitos (`M0`–`M8`).
- [`docs/decisions.md`](docs/decisions.md) — Registro de decisiones técnicas (ADRs `ADR-001` a `ADR-028`).
- [`docs/specs/`](docs/specs/) — Especificaciones detalladas por hito (metodología SDD).
- [`docs/security-audit-report.md`](docs/security-audit-report.md) — Reporte de auditoría de seguridad, confidencialidad y cobertura.
- [`docs/e2e-verification-report.md`](docs/e2e-verification-report.md) — Evidencia de pruebas E2E en vivo contra AWS y Sandbox.

---

## 10. Lista de Chequeo de Criterios de Evaluación

| Criterio | Estado | Cómo se cumple en esta implementación |
| :--- | :---: | :--- |
| **README completado correctamente** | `[x]` | Documentación completa en español con arquitectura, flujo de 5 pasos, diagrama ER en Mermaid, galería de pantallas, URL pública de la aplicación y Swagger, enlace a colección Postman, tablas de cobertura Jest (`>80%`), controles OWASP, despliegue en AWS y guía local/cloud (sin menciones de marca externa ni credenciales). |
| **Imágenes rápidas y sin desbordamientos UI/UX** | `[x]` | 5 ilustraciones SVG locales ultraligeras (`454 B` – `1.5 KB`) con `loading="lazy"`, contenedores acotados (`height: 11rem; object-fit: contain; overflow: hidden`) y miniaturas `52×52` con `flex-shrink: 0` en el Backdrop, evitando CLS y desbordamientos en móvil y escritorio. |
| **Funcionalidad completa del flujo de pago con tarjeta (5 pasos)** | `[x]` | Catálogo con stock en vivo → Modal de tarjeta y envío (validaciones en tiempo real Luhn/`MM/AA`/CVC, detección Visa/MasterCard, UX localizada en español para Colombia con `+57` fijo, 33 departamentos, país bloqueado y términos fijos sobre los botones) → Resumen Material Backdrop → Pago real en Sandbox con liquidación atómica de inventario + creación de `Delivery` → Retorno al catálogo con stock actualizado y resiliencia ante `F5` en todos los pasos (`ADR-028`). |
| **API REST funcionando correctamente** | `[x]` | 12 endpoints REST en NestJS + Prisma/PostgreSQL con semántica HTTP correcta (`200/201/400/401/404/409/502`), totales autoritativos en centavos COP (`BigInt`), firma SHA-256, polling acotado + sincronización bajo demanda + webhook verificado con `timingSafeEqual`, prevención de sobreventa y cobros duplicados (`409`), Swagger público (`/api/docs`) y colección Postman. |
| **Cobertura >80% con pruebas unitarias (Backend y Frontend)** | `[x]` | Pruebas escritas con **Jest** y validadas en CI: **Backend** `96.24%` Stmts / `82.89%` Branches / `98.86%` Funcs / `96.12%` Lines (77 tests); **Frontend** `98.38%` Stmts / `95.38%` Branches / `100.00%` Funcs / `98.35%` Lines (60 tests); más 4 pruebas de aserciones CDK en `infra/`. |
| **App y API desplegados en la nube (AWS)** | `[x]` | Los 3 stacks CDK activos y verificados en vivo en AWS `us-east-2`: **Frontend SPA** en CloudFront HTTPS (`https://d2a1x887n4luf9.cloudfront.net`), **Backend API + Swagger** en Lambda/API Gateway HTTPS (`https://oawu0wl0a1.execute-api.us-east-2.amazonaws.com/api/docs`) y **PostgreSQL 16 TLS** en Amazon RDS, con CORS bloqueado al origen de CloudFront. |
| **[Bonus] Alineación OWASP, HTTPS y cabeceras de seguridad** | `[x]` | HTTPS obligatorio, Helmet verificado en vivo (`HSTS preload`, `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `COOP`/`CORP`), `ValidationPipe` estricto, `@nestjs/throttler`, Prisma parametrizado, RDS `rds.force_ssl=1`, tokenización directa desde el navegador (cero PAN/CVC en Redux/storage/Backend/BD) y escaneo de secretos en CI. |
| **[Bonus] Diseño responsive y multi-navegador** | `[x]` | Enfoque **mobile-first** validado contra viewport **iPhone SE 2020 (`375×667`)** hasta escritorio, usando Flexbox/CSS Grid estándar, modal tipo bottom-sheet en móvil y centrado en escritorio, sin overflow horizontal. |
| **[Bonus] Habilidades CSS** | `[x]` | Metodología **BEM** (`bloque__elemento--modificador`) por componente combinada con CSS custom properties y tokens Tailwind, patrón Material Backdrop (`PaymentSummaryBackdrop.css`), addon integrado `+57` y footer fijo con términos anclados. |
| **[Bonus] Clean Code** | `[x]` | TypeScript estricto en los 3 workspaces, ESLint + Prettier verificados en CI, módulos pequeños de responsabilidad única, ADRs trazables, commits atómicos Conventional Commits y flujo de ramas `feat/*` con Pull Requests. |
| **[Bonus] Arquitectura Hexagonal (Ports & Adapters)** | `[x]` | Separación estricta `domain/` → `application/` (puertos y casos de uso) → `infrastructure/` (controladores delgados y adaptadores Prisma/Pasarela), blindada automáticamente en CI mediante reglas ESLint `no-restricted-imports`. |
| **[Bonus] Railway Oriented Programming (ROP)** | `[x]` | Pipeline explícito `Result<T, E>` (`ok`, `err`, `andThen`, `andThenAsync`, `map`) aplicado en entidades, repositorios, adaptadores y los 11 casos de uso, con mapeo centralizado de errores de dominio a códigos HTTP (`unwrapResultOrThrow`). |

---

## 11. Valor Agregado (Implementaciones Adicionales de Alto Valor)

Además de los requisitos solicitados, se incorporaron prácticas e infraestructura orientadas a calidad, mantenibilidad y operación en producción:

- **GitHub Actions CI (`.github/workflows/ci.yml`):** pipeline automatizado de 4 jobs en paralelo en cada Pull Request (`Security & Secrets Hygiene`, `Backend Lint/Build/Coverage >80%`, `Frontend Lint/Build/Storybook/Coverage >80%` e `Infrastructure AWS CDK`), bloqueando regresiones de calidad, cobertura, límites hexagonales o filtración de secretos.
- **Storybook 8 (`frontend/.storybook/`):** documentación interactiva de todos los átomos, moléculas y organismos con preset de viewport **iPhone SE (`375×667`)** para revisar estados visuales (stock normal/bajo/agotado, errores de formulario, Backdrop y panel de estado) de forma aislada y compilado en CI (`build-storybook`).
- **Atomic Design (`atoms/`, `molecules/`, `organisms/`, `templates/`, `pages/`):** descomposición modular de la interfaz que facilita la reutilización de componentes, la consistencia visual con BEM y pruebas unitarias altamente enfocadas.
- **Scripting operativo y automatización (`scripts/`):**
  - [`scripts/dev-local.sh`](scripts/dev-local.sh) y [`scripts/stop-local.sh`](scripts/stop-local.sh): arranque del entorno local completo en un solo comando (Docker PostgreSQL + migraciones + seed + Backend + Frontend) con validación de puertos libres y limpieza recursiva de procesos hijos.
  - [`scripts/prepare-lambda-bundle.sh`](scripts/prepare-lambda-bundle.sh): empaquetado optimizado de Lambda (poda de dependencias de compilación de `280 MB` a `118 MB`) con prueba real de carga del handler Node antes del despliegue.
  - [`scripts/deploy-aws.sh`](scripts/deploy-aws.sh): despliegue automatizado de los 3 stacks CDK, sincronización de migraciones/seed en RDS y publicación del Frontend con invalidación de CloudFront.
- **Pruebas E2E automatizadas para Backend y Pasarela Sandbox (`scripts/verify-e2e-sandbox.mjs`):** runner Node.js 22 ESM sin dependencias externas que verifica de punta a punta el Backend desplegado contra la pasarela Sandbox real (`APPROVED` + descuento atómico de stock + `Delivery`, `DECLINED` sin descuento de stock, guardia `409 Conflict` con token fresco, Swagger y cabeceras OWASP), protegido con `--confirm-live` para evitar modificaciones accidentales en entornos remotos.

---

## 12. Créditos y Herramientas de Desarrollo

| Rol / Componente | Detalle |
| :--- | :--- |
| **Desarrollador** | Daniel Alberto Bernal |
| **Metodología** | SDD liviano (*Spec-Driven Development*) |
| **Modelo principal** | Gemini 4 Neon |
| **Harness** | Antigravity |
| **Modelo de revisión de Pull Requests** | Claude Opus |
