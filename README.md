# oweAfriend 🤝

Una web para grupos (viajes, pisos compartidos, cenas) que registra gastos, calcula
**quién debe a quién** y propone la forma de saldar con **el menor número de pagos**.

Funciona 100 % en local y offline: sin APIs externas, con datos de ejemplo incluidos.

## Qué hace (versión base)

- **Grupos y miembros**: crea grupos y añade personas.
- **Gastos con 4 tipos de reparto**:
  - *A partes iguales* (eligiendo quién participa)
  - *Importes exactos* (deben sumar el total)
  - *Porcentajes* (deben sumar 100 %, admiten decimales)
  - *Participaciones* (p. ej. 2 para quien cuenta doble)
- **Balances**: cuánto pagó y consumió cada persona y su saldo neto.
- **Propuesta de liquidación** con un algoritmo voraz (como mucho *n − 1* pagos).
- **Pagos para saldar** ("Ana pagó 20 € a Luis"), con un clic desde la propuesta.
- **Una sola moneda (EUR) y redondeo exacto a céntimos**: todo se guarda en céntimos
  enteros y los céntimos sueltos se reparten con el método del resto mayor, así que
  los balances **siempre suman 0**.

## Requisitos

- **Node.js 22.13 o superior** (se usa el módulo integrado `node:sqlite`, así que no hay
  dependencias nativas que compilar). Probado con Node 26.
- npm 10+

## Puesta en marcha

```bash
npm install
npm run dev
```

- Web: <http://localhost:5173>
- API: <http://127.0.0.1:3001/api/groups>

La primera vez que arranca, si la base de datos está vacía, carga los datos de ejemplo
automáticamente (3 grupos: *Viaje a Lisboa*, *Piso calle Pez* y *Cena de Navidad*).

## Scripts

| Comando             | Qué hace                                                         |
| ------------------- | ---------------------------------------------------------------- |
| `npm run dev`       | Arranca API (con recarga) y web a la vez                         |
| `npm test`          | Ejecuta todos los tests (Vitest)                                 |
| `npm run typecheck` | Comprueba tipos de TypeScript en todos los paquetes              |
| `npm run seed`      | **Borra** la base de datos local y la rellena con datos de ejemplo (para antes la API) |
| `npm run build`     | Compila la web para producción (`apps/web/dist`)                 |

Variables de entorno opcionales de la API: `API_PORT` (3001), `API_HOST` (127.0.0.1) y
`DB_PATH` (por defecto `apps/server/data/oweafriend.db`).

## Estructura

```
packages/
  core/        Lógica pura, sin interfaz ni E/S, con la mayoría de los tests
    money.ts     Céntimos, parseo ("12,50" → 1250) y formato
    allocate.ts  Reparto proporcional exacto (método del resto mayor, con BigInt)
    split.ts     Los 4 tipos de reparto y su validación
    balances.ts  Saldo de cada persona a partir de gastos y pagos
    settle.ts    Propuesta de liquidación (algoritmo voraz)
apps/
  server/      API REST con Fastify + SQLite (node:sqlite)
  web/         Interfaz con React + Vite + React Router
```

El frontend usa el mismo `@oweafriend/core` para validar y previsualizar el reparto
mientras escribes, y el servidor lo usa para validar antes de guardar y calcular balances.

## Cómo funcionan las cuentas

- **Saldo** de una persona = lo que pagó − lo que le corresponde + pagos enviados − pagos recibidos.
  Positivo: le deben dinero. Negativo: debe dinero.
- **Redondeo**: al repartir 10 € entre 3, cada uno recibe 3,33 € y el céntimo sobrante va a
  quien tenga mayor resto (en empate, al primero de la lista): 3,34 + 3,33 + 3,33 = 10,00.
  Es determinista: el mismo gasto siempre da las mismas cuotas.
- **Liquidación voraz**: en cada paso, quien más debe paga a quien más tiene que recibir la
  cantidad máxima posible. No garantiza el mínimo absoluto de pagos (ese problema es
  NP-difícil), pero se acerca mucho y nunca pasa de *n − 1* pagos.

## API

| Método | Ruta                                       | Descripción                         |
| ------ | ------------------------------------------ | ----------------------------------- |
| GET    | `/api/groups`                              | Lista de grupos con totales         |
| POST   | `/api/groups`                              | `{ name, members: string[] }`       |
| GET    | `/api/groups/:id`                          | Grupo con miembros, gastos y pagos  |
| DELETE | `/api/groups/:id`                          | Borra el grupo y todo su contenido  |
| POST   | `/api/groups/:id/members`                  | `{ name }`                          |
| POST   | `/api/groups/:id/expenses`                 | `{ description, amountCents, paidBy, split, date? }` |
| DELETE | `/api/groups/:id/expenses/:expenseId`      |                                     |
| POST   | `/api/groups/:id/payments`                 | `{ fromId, toId, amountCents, date? }` |
| DELETE | `/api/groups/:id/payments/:paymentId`      |                                     |
| GET    | `/api/groups/:id/balances`                 | Balances y propuesta de liquidación |

Los importes van siempre en **céntimos enteros**. Ejemplo de `split`:

```json
{ "type": "shares", "parts": [{ "memberId": "…", "value": 2 }, { "memberId": "…", "value": 1 }] }
```

En `equal` se ignora `value`; en `exact` es en céntimos; en `percent`, el porcentaje.

## Tests

```bash
npm test
```

- `packages/core`: repartos, redondeo, balances y liquidación, incluidos tests de
  propiedades con miles de casos aleatorios (las cuotas siempre suman el total y tras
  aplicar la liquidación todo el mundo queda a 0).
- `apps/server`: la API completa contra una base de datos SQLite en memoria.

## Próximos pasos posibles

Editar gastos, varias monedas, liquidación óptima (mínimo de pagos), exportar a CSV,
autenticación e invitaciones al grupo.

## Licencia

[MIT](LICENSE)
