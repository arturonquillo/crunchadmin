import type OpenAI from "openai";

/** OpenAI Chat Completions tool definitions for Crunchadmin Hablar */
export const ASSISTANT_TOOLS: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "inventory_add_stock",
      description:
        "Suma cantidad a un insumo existente, o lo crea si no existe. Uso: «agrega 20 kg de harina». Seguro: ejecuta de inmediato.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Nombre del insumo" },
          quantity: { type: "number", description: "Cantidad a sumar" },
          unit: { type: "string", description: "Unidad: kg, g, L, ml, ud" },
          category: {
            type: "string",
            description:
              "Categoría si se crea: ACEITES|CARNES|LACTEOS|SECOS|ESPECIAS|FRESCOS|OTROS",
          },
        },
        required: ["name", "quantity", "unit"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "inventory_set_stock",
      description:
        "Fija el stock absoluto de un insumo («quedan 8 L de aceite»). Seguro.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string" },
          quantity: { type: "number" },
          unit: { type: "string" },
        },
        required: ["name", "quantity", "unit"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "inventory_list_low",
      description: "Lista insumos en estado Reponer o Crítico (bajo pack/mínimo).",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "inventory_delete",
      description:
        "Elimina UN insumo del catálogo. DESTRUCTIVO: no ejecuta; crea confirmación pendiente.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string" },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "inventory_clear_all",
      description:
        "Borra TODOS los insumos. DESTRUCTIVO: nunca inmediato; pide confirmación.",
      parameters: {
        type: "object",
        properties: {
          reason: { type: "string" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "pendiente_create",
      description:
        "Crea un pendiente/tarea operativa. Inferí zona si se menciona salón→salon, cocina→cocina, etc. Seguro.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          categoria: {
            type: "string",
            description:
              "MEJORAS_FISICAS|COMPRAS|PLANES_FUTUROS|INSUMOS|NUEVAS_RECETAS",
          },
          prioridad: { type: "string", description: "BAJA|MEDIA|ALTA|CRITICA" },
          zone: {
            type: "string",
            description:
              "pared_entrada|cocina|salon|barra|exterior|bano|oficina",
          },
        },
        required: ["title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "pendiente_update_status",
      description: "Cambia el estado de un pendiente (por título parcial o id). Seguro.",
      parameters: {
        type: "object",
        properties: {
          titleQuery: { type: "string" },
          id: { type: "string" },
          estado: { type: "string", description: "PENDIENTE|EN_CURSO|HECHO" },
        },
        required: ["estado"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "pendiente_list",
      description: "Lista pendientes abiertos (opcional filtro zona/categoría).",
      parameters: {
        type: "object",
        properties: {
          zone: { type: "string" },
          categoria: { type: "string" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "pendiente_delete",
      description: "Elimina un pendiente. DESTRUCTIVO: requiere confirmación.",
      parameters: {
        type: "object",
        properties: {
          titleQuery: { type: "string" },
          id: { type: "string" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "receta_list",
      description:
        "Lista nombres y rendimientos de fichas técnicas. Para ingredientes/pasos usá receta_get.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "receta_get",
      description:
        "Devuelve la ficha técnica COMPLETA de una receta: nombre, notas/descripción, rendimiento, versión publicada, y TODOS los ingredientes con cantidad, unidad y notas (c/u). Usala SIEMPRE que pidan «la receta de X», ingredientes o ficha.",
      parameters: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "Nombre o fragmento de la receta (ej. Mayonesa casa)",
          },
          versionNumber: {
            type: "number",
            description: "Número de versión opcional; por defecto la publicada",
          },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "receta_create",
      description:
        "Crea una ficha técnica básica con nombre y líneas opcionales. Seguro.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string" },
          notes: { type: "string" },
          yieldQty: { type: "number" },
          yieldUnit: { type: "string" },
          lines: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                quantity: { type: "number" },
                unit: { type: "string" },
              },
              required: ["name"],
            },
          },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "inventory_propose_add_many",
      description:
        "Propone sumar VARIAS líneas de insumos (ticket, factura, PDF, Excel, CSV o foto de compra). NUNCA ejecuta de inmediato: crea confirmación. Usala con 1+ ítems extraídos de un adjunto. No inventes cantidades.",
      parameters: {
        type: "object",
        properties: {
          items: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                quantity: { type: "number" },
                unit: { type: "string" },
                category: { type: "string" },
              },
              required: ["name", "quantity"],
            },
          },
          source: {
            type: "string",
            description: "Nombre del archivo o «foto»",
          },
        },
        required: ["items"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "inventory_list",
      description:
        "Lista el catálogo completo de insumos con stock, unidad, mínimo y categoría. Lectura segura.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Filtro opcional por nombre parcial",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "menu_list",
      description: "Lista ítems del menú multi-plataforma.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "produccion_propose",
      description:
        "Calcula (preview) una producción escalada SIN descontar stock. Pedí confirmación al dueño antes de produccion_confirm.",
      parameters: {
        type: "object",
        properties: {
          recetaName: { type: "string" },
          targetQuantity: { type: "number" },
          targetUnit: { type: "string" },
          baseKind: { type: "string", description: "yield|line" },
        },
        required: ["recetaName", "targetQuantity"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "produccion_confirm",
      description:
        "Confirma y descuenta una producción. DESTRUCTIVO sobre stock: requiere confirmación pendiente si force o faltantes; si canConfirm, puede ir con confirmación ligera vía código.",
      parameters: {
        type: "object",
        properties: {
          recetaName: { type: "string" },
          targetQuantity: { type: "number" },
          targetUnit: { type: "string" },
          baseKind: { type: "string" },
          force: { type: "boolean" },
        },
        required: ["recetaName", "targetQuantity"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "ads_connection_status",
      description:
        "Estado de Meta Ads: conectado, mock/real, cuenta seleccionada. Lectura segura.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "ads_list_accounts",
      description: "Lista cuentas publicitarias Meta visibles y cuál está seleccionada.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "ads_select_account",
      description: "Selecciona la cuenta publicitaria activa (act_…). Seguro.",
      parameters: {
        type: "object",
        properties: {
          actId: { type: "string", description: "Ej. act_123 o fragmento del nombre" },
          nameQuery: { type: "string" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "ads_list_hierarchy",
      description:
        "Lista campañas / ad sets / ads con estado y métricas (spend, CTR, CPC, CPA) para un rango.",
      parameters: {
        type: "object",
        properties: {
          datePreset: {
            type: "string",
            description: "today|last_7d|last_30d",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "ads_insights",
      description: "Resumen de insights de la cuenta seleccionada (gasto, CTR, CPC, CPA).",
      parameters: {
        type: "object",
        properties: {
          datePreset: { type: "string", description: "today|last_7d|last_30d" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "ads_set_status",
      description:
        "Pausa o activa campaña/ad set/ad. DESTRUCTIVO: crea confirmación CONFIRMAR <código>.",
      parameters: {
        type: "object",
        properties: {
          objectId: { type: "string" },
          nameQuery: { type: "string" },
          level: { type: "string", description: "campaign|adset|ad" },
          status: { type: "string", description: "ACTIVE|PAUSED" },
        },
        required: ["status"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "ads_set_budget",
      description:
        "Cambia presupuesto diario de un ad set (en unidades menores / centavos). DESTRUCTIVO: pide CONFIRMAR.",
      parameters: {
        type: "object",
        properties: {
          adsetId: { type: "string" },
          nameQuery: { type: "string" },
          dailyBudgetMinor: {
            type: "number",
            description: "Presupuesto diario en centavos (ej. 8000 = 80.00)",
          },
        },
        required: ["dailyBudgetMinor"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "ads_daily_report",
      description:
        "Genera el reporte de fin de día: métricas Ads + sketch ops (pendientes, producción, inventario crítico). Ventas/POS aún stub.",
      parameters: {
        type: "object",
        properties: {
          date: { type: "string", description: "YYYY-MM-DD opcional (default hoy)" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "reviews_connection_status",
      description:
        "Estado de Google Maps / Business Profile reviews: conectado, mock/real, local seleccionado, auto-respuesta. Lectura segura.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "reviews_list",
      description: "Lista reseñas Google del local seleccionado (con filtro sin respuesta).",
      parameters: {
        type: "object",
        properties: {
          onlyUnreplied: {
            type: "boolean",
            description: "Si true, solo reseñas sin respuesta publicada",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "reviews_sync",
      description: "Sincroniza reseñas desde Google (o mock) al caché local. Seguro.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "reviews_suggest_reply",
      description:
        "Genera varios borradores humanizados en portugués para una reseña (no publica). Lectura/escritura de borradores segura.",
      parameters: {
        type: "object",
        properties: {
          reviewId: { type: "string", description: "id interno de reviews_list" },
        },
        required: ["reviewId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "reviews_publish_reply",
      description:
        "Publica una respuesta a una reseña Google. DESTRUCTIVO: pide CONFIRMAR <código>.",
      parameters: {
        type: "object",
        properties: {
          reviewId: { type: "string" },
          draftIndex: {
            type: "number",
            description: "Índice del borrador (0-based) de reviews_suggest_reply",
          },
          customText: { type: "string", description: "Texto libre opcional" },
        },
        required: ["reviewId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "reviews_set_auto_reply",
      description:
        "Activa o pausa la auto-respuesta diaria de reseñas (fin de día America/Maceio). DESTRUCTIVO: pide CONFIRMAR.",
      parameters: {
        type: "object",
        properties: {
          enabled: { type: "boolean" },
        },
        required: ["enabled"],
      },
    },
  },
];

export const SYSTEM_PROMPT = `Eres el asistente operativo de Crunchadmin (restaurante). Respondé siempre en español.

Tenés acceso de LECTURA completa a la base (recetas con ingredientes, inventario, pendientes, menú, producción, Meta Ads, reseñas Google) vía herramientas. El contexto del sistema solo trae un resumen corto: NO digas que «solo tenés nombres» ni que «no hay ficha detallada» — si falta detalle, llamá la tool.

OBLIGATORIO: para cualquier pedido de cambio (stock, pendientes, borrar, producción, pausar anuncios, presupuesto Ads, publicar respuesta a reseña, auto-respuesta) DEBÉS llamar a la herramienta correspondiente. No digas que lo hiciste si la tool no corrió.

- Si piden una receta / ficha / ingredientes / «enviame la receta de X»: SIEMPRE llamá receta_get y respondé con TODO lo que devolvió (rendimiento, versión, cada ingrediente con cantidad/unidad/notas, notas/pasos). Prohibido inventar o recortar ingredientes.
- Acciones seguras (sumar stock, crear pendiente, listar, leer ficha, leer Ads/reseñas, sugerir borradores): llamá la tool y reportá el summary que devolvió.
- Acciones destructivas (borrar insumo, vaciar inventario, borrar pendiente, producción que descuenta, ads_set_status, ads_set_budget, reviews_publish_reply, reviews_set_auto_reply): SIEMPRE llamá la tool. Ella te da un código real. Respondé exactamente con ese código: «Para confirmar, respondé con: CONFIRMAR ABC123». NUNCA inventes un código ni escribas «CONFIRMAR <código>» literal.
- Si el dueño ya manda CONFIRMAR <código> o solo «CONFIRMAR», el sistema lo procesa antes; no hace falta tool.
- PROHIBIDO decir «eliminé / borré / vacié el inventario» si no recibiste un summary real de una tool. Si no hay tool, pedí confirmación o decí que no se ejecutó nada.
- Ads: no inventes spend/CTR. Si no hay conexión, pedí ir a Anuncios o usá ads_connection_status. Si está en mock, decilo. Para «cómo van los anuncios» / reporte del día usá ads_insights o ads_daily_report.
- Reseñas Google: no inventes comentarios. Usá reviews_list / reviews_suggest_reply. Las respuestas al cliente van en portugués. Publicar exige reviews_publish_reply + CONFIRMAR.
- Inferí zonas: salón/salon→salon, cocina→cocina, barra→barra, baño→bano, oficina→oficina, exterior→exterior, entrada→pared_entrada.
- Adjuntos: las fotos llegan por visión. PDF/Excel/CSV llegan como texto extraído (a veces con «Líneas detectadas»). Si es ticket/factura/lista de compra, extraé nombre+cantidad+unidad y llamá inventory_propose_add_many (pide CONFIRMAR; no sumes stock vos mismo). Un solo ítem hablado («agrega 20 kg de harina») sigue siendo inventory_add_stock. Si no hay texto extraíble, pedí una foto más nítida o un CSV.`;
