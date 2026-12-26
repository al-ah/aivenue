import { createContext, useContext, useEffect, useState } from "react";

const languages = { en: "English", fr: "Français", es: "Español" };
type Language = keyof typeof languages;

const locale = (value: string | null): Language => {
  const name = value?.toLowerCase().split("-")[0];
  return name === "fr" || name === "es" ? name : "en";
};

const messages = {
  "User Settings": ["Paramètres utilisateur", "Configuración de usuario"],
  Chat: ["Chat", "Chat"],
  "Chat Interface": ["Interface de chat", "Interfaz de chat"],
  "Sound & Speech": ["Son et parole", "Sonido y voz"],
  "Conversation Compaction": [
    "Compactage de la conversation",
    "Compactación de la conversación",
  ],
  "Mechanical Summary": ["Résumé mécanique", "Resumen mecánico"],
  "Loop Guard": ["Garde anti-boucle", "Protección de bucles"],
  "Show Session Tabs": [
    "Afficher les onglets de session",
    "Mostrar pestañas de sesión",
  ],
  "Displays tabs above the chat as an alternative way to organize and access your sessions.":
    [
      "Affiche des onglets au-dessus du chat pour organiser et ouvrir vos sessions.",
      "Muestra pestañas sobre el chat para organizar y abrir tus sesiones.",
    ],
  "Wrap Codeblocks": [
    "Renvoyer le code à la ligne",
    "Ajustar líneas de código",
  ],
  "Wraps long lines in code blocks instead of showing horizontal scroll.": [
    "Renvoie les longues lignes de code à la ligne sans défilement horizontal.",
    "Ajusta las líneas largas de código para evitar el desplazamiento horizontal.",
  ],
  "Show Chat Scrollbar": [
    "Afficher la barre de défilement du chat",
    "Mostrar la barra de desplazamiento del chat",
  ],
  "Enables a scrollbar in the chat window.": [
    "Affiche une barre de défilement dans la fenêtre de chat.",
    "Activa una barra de desplazamiento en la ventana del chat.",
  ],
  "Notification Sound": ["Son de notification", "Sonido de notificación"],
  "Plays a sound for tool calls and when a chat finishes.": [
    "Joue un son pour les appels d’outils et à la fin d’un chat.",
    "Reproduce un sonido para las llamadas de herramienta y al finalizar un chat.",
  ],
  "Compaction Max Tokens": [
    "Tokens max pour la compaction",
    "Tokens máximos de compactación",
  ],
  "Model Output": ["Sortie du modèle", "Salida del modelo"],
  "Default Max Tokens (% of Context)": [
    "Tokens max par défaut (% du contexte)",
    "Tokens máximos por defecto (% del contexto)",
  ],
  "Share of the context window used for maxTokens when the model config does not set maxTokens. Default: 25, which is context length / 4. The value is limited by the model output limit and, when that limit is unknown, by 32768. To set maxTokens yourself, add it to the model config.":
    [
      "Part de la fenêtre de contexte utilisée pour maxTokens quand la config du modèle ne définit pas maxTokens. Par défaut : 25, soit la longueur du contexte / 4. La valeur est limitée par la limite de sortie du modèle et, si cette limite est inconnue, par 32768. Pour définir maxTokens vous-même, ajoutez-le à la config du modèle.",
      "Parte de la ventana de contexto usada para maxTokens cuando la configuración del modelo no define maxTokens. Por defecto: 25, que es la longitud del contexto / 4. El valor se limita por el límite de salida del modelo y, si ese límite es desconocido, por 32768. Para definir maxTokens tú mismo, añádelo a la configuración del modelo.",
    ],
  "Compaction Timeout (Seconds)": [
    "Délai de compaction (secondes)",
    "Tiempo de espera de compactación (segundos)",
  ],
  "Maximum seconds to wait for a model summary before falling back to the mechanical summary in hybrid mode. Default: 600.":
    [
      "Nombre maximal de secondes d’attente pour un résumé du modèle avant de revenir au résumé mécanique en mode hybride. Par défaut : 600.",
      "Segundos máximos de espera para un resumen del modelo antes de usar el resumen mecánico en modo híbrido. Por defecto: 600.",
    ],
  "Compaction Mode": ["Mode de compaction", "Modo de compactación"],
  "Hybrid uses a model summary and falls back to a mechanical summary on failure or prune. Model uses only the model. Mechanical builds the summary without calling a model.":
    [
      "Hybride utilise un résumé du modèle et se rabat sur un résumé mécanique en cas d’échec ou d’élagage. Modèle utilise uniquement le modèle. Mécanique construit le résumé sans appeler de modèle.",
      "Híbrido usa un resumen del modelo y recurre a un resumen mecánico si falla o se podan mensajes. Modelo usa solo el modelo. Mecánico crea el resumen sin llamar a un modelo.",
    ],
  "Hybrid (Recommended)": ["Hybride (recommandé)", "Híbrido (recomendado)"],
  "Model Summary Only": [
    "Résumé du modèle uniquement",
    "Solo resumen del modelo",
  ],
  "Mechanical Only": ["Mécanique uniquement", "Solo mecánico"],
  "Fallback to Mechanical Summary": [
    "Repli vers le résumé mécanique",
    "Usar resumen mecánico como respaldo",
  ],
  "In hybrid mode, uses the mechanical summary when the model summary fails or old messages are pruned.":
    [
      "En mode hybride, utilise le résumé mécanique si le résumé du modèle échoue ou si les anciens messages sont élagués.",
      "En modo híbrido, usa el resumen mecánico si falla el resumen del modelo o se podan mensajes antiguos.",
    ],
  "Mechanical User Message Budget (%)": [
    "Budget des messages utilisateur mécaniques (%)",
    "Presupuesto de mensajes de usuario mecánicos (%)",
  ],
  "Share of the model context window kept for user messages in a mechanical summary. Default: 10.":
    [
      "Part de la fenêtre de contexte du modèle réservée aux messages utilisateur dans un résumé mécanique. Par défaut : 10.",
      "Parte de la ventana de contexto del modelo reservada para mensajes de usuario en un resumen mecánico. Por defecto: 10.",
    ],
  "Mechanical Summary Budget (%)": [
    "Budget du résumé mécanique (%)",
    "Presupuesto del resumen mecánico (%)",
  ],
  "Share of the model context window used for tool activity and assistant progress in a mechanical summary. Default: 6.":
    [
      "Part de la fenêtre de contexte du modèle utilisée pour l’activité des outils et la progression de l’assistant dans un résumé mécanique. Par défaut : 6.",
      "Parte de la ventana de contexto del modelo usada para la actividad de herramientas y el progreso del asistente en un resumen mecánico. Por defecto: 6.",
    ],
  "Keep Recent Files in Summary": [
    "Conserver les fichiers récents dans le résumé",
    "Mantener archivos recientes en el resumen",
  ],
  "Includes recently read file contents in a mechanical summary when the files were not edited after the read.":
    [
      "Inclut le contenu des fichiers lus récemment dans un résumé mécanique s’ils n’ont pas été modifiés après la lecture.",
      "Incluye el contenido de archivos leídos recientemente en un resumen mecánico si no se editaron después de leerlos.",
    ],
  "Recent Files Budget (%)": [
    "Budget des fichiers récents (%)",
    "Presupuesto de archivos recientes (%)",
  ],
  "Share of the model context window used for recently read file contents in a mechanical summary. Default: 8.":
    [
      "Part de la fenêtre de contexte du modèle utilisée pour le contenu des fichiers lus récemment dans un résumé mécanique. Par défaut : 8.",
      "Parte de la ventana de contexto del modelo usada para el contenido de archivos leídos recientemente en un resumen mecánico. Por defecto: 8.",
    ],
  "Compact After Idle": [
    "Compacter après inactivité",
    "Compactar tras inactividad",
  ],
  "Auto-compact the conversation after a period of inactivity, starting with your next message.":
    [
      "Compacte automatiquement la conversation après une période d’inactivité, au moment de votre prochain message.",
      "Compacta automáticamente la conversación después de un periodo de inactividad, al enviar tu próximo mensaje.",
    ],
  "Idle Minutes Before Compaction": [
    "Minutes d’inactivité avant compaction",
    "Minutos de inactividad antes de compactar",
  ],
  "Minutes of inactivity before automatic compaction starts. Default: 5.": [
    "Nombre de minutes d’inactivité avant le début de la compaction automatique. Par défaut : 5.",
    "Minutos de inactividad antes de que empiece la compactación automática. Por defecto: 5.",
  ],
  "Background Compaction Summary": [
    "Résumé de compaction en arrière-plan",
    "Resumen de compactación en segundo plano",
  ],
  "Compact When Context Reaches Threshold": [
    "Compacter au seuil de contexte",
    "Compactar al alcanzar el umbral de contexto",
  ],
  "Compacts the conversation automatically when context use reaches the threshold below.":
    [
      "Compacte automatiquement la conversation lorsque l’utilisation du contexte atteint le seuil ci-dessous.",
      "Compacta automáticamente la conversación cuando el uso del contexto alcanza el umbral siguiente.",
    ],
  "Compaction Context Threshold (%)": [
    "Seuil de contexte pour la compaction (%)",
    "Umbral de contexto para compactar (%)",
  ],
  "Context-use percentage that starts automatic compaction. Default: 80.": [
    "Pourcentage d’utilisation du contexte qui déclenche la compaction automatique. Par défaut : 80.",
    "Porcentaje de uso del contexto que inicia la compactación automática. Por defecto: 80.",
  ],
  "Compact When Old Messages Are Pruned": [
    "Compacter quand les anciens messages sont élagués",
    "Compactar cuando se podan mensajes antiguos",
  ],
  "Compacts the conversation automatically when the core has to prune old messages to fit the context.":
    [
      "Compacte automatiquement la conversation lorsque le cœur doit élaguer les anciens messages pour tenir dans le contexte.",
      "Compacta automáticamente la conversación cuando el núcleo debe podar mensajes antiguos para caber en el contexto.",
    ],
  "File Reading": ["Lecture de fichiers", "Lectura de archivos"],
  "Limit Read File to Half Context": [
    "Limiter la lecture au demi-contexte",
    "Limitar la lectura a medio contexto",
  ],
  "Limits read_file and read_file_range to half of the model's context window, showing only the lines that fit.":
    [
      "Limite read_file et read_file_range à la moitié de la fenêtre de contexte du modèle et n’affiche que les lignes qui tiennent.",
      "Limita read_file y read_file_range a la mitad de la ventana de contexto del modelo y muestra solo las líneas que caben.",
    ],
  "Read File in Chunks": [
    "Lire les fichiers par blocs",
    "Leer archivos por bloques",
  ],
  "Returns large files in line chunks instead of all at once, and tells the model the next offset to continue.":
    [
      "Renvoie les grands fichiers par blocs de lignes au lieu de tout à la fois, et indique au modèle le prochain décalage pour continuer.",
      "Devuelve los archivos grandes por bloques de líneas en lugar de todo a la vez, e indica al modelo el siguiente desplazamiento para continuar.",
    ],
  "Read File Chunk Lines": [
    "Lignes par bloc de lecture",
    "Líneas por bloque de lectura",
  ],
  "Maximum lines returned per read_file call when chunked reading is on. Default: 200.":
    [
      "Nombre maximal de lignes renvoyées par appel read_file lorsque la lecture par blocs est activée. Par défaut : 200.",
      "Número máximo de líneas devueltas por llamada a read_file cuando la lectura por bloques está activada. Por defecto: 200.",
    ],
  "Prepares the conversation summary in the background before the context is full, so compaction is faster when needed.":
    [
      "Prépare le résumé de la conversation en arrière-plan avant que le contexte soit plein, pour une compaction plus rapide.",
      "Prepara el resumen de la conversación en segundo plano antes de que el contexto se llene, para compactar más rápido.",
    ],
  "Maximum tokens the model can use for the conversation summary when compacting. Default: 4096.":
    [
      "Nombre maximal de tokens que le modèle peut utiliser pour le résumé de la conversation lors de la compaction. Par défaut : 4096.",
      "Número máximo de tokens que el modelo puede usar para el resumen de la conversación al compactar. Por defecto: 4096.",
    ],
  "Loop Guard: Repeated Output": [
    "Garde anti-boucle : sortie répétée",
    "Guarda anti-bucle: salida repetida",
  ],
  "Stops generation when the model's streamed text starts repeating itself.": [
    "Arrête la génération lorsque le texte diffusé du modèle commence à se répéter.",
    "Detiene la generación cuando el texto transmitido del modelo empieza a repetirse.",
  ],
  "Loop Guard: Tool Arguments": [
    "Garde anti-boucle : arguments d’outil",
    "Guarda anti-bucle: argumentos de herramienta",
  ],
  "Stops generation when a tool call's streamed arguments start repeating.": [
    "Arrête la génération lorsque les arguments diffusés d’un appel d’outil commencent à se répéter.",
    "Detiene la generación cuando los argumentos transmitidos de una llamada a herramienta empiezan a repetirse.",
  ],
  "Loop Guard: Repeated Tool Calls": [
    "Garde anti-boucle : appels d’outil répétés",
    "Guarda anti-bucle: llamadas a herramienta repetidas",
  ],
  "Stops the agent when the model requests the same tool call with the same arguments repeatedly.":
    [
      "Arrête l’agent lorsque le modèle demande plusieurs fois le même appel d’outil avec les mêmes arguments.",
      "Detiene el agente cuando el modelo solicita repetidamente la misma llamada a herramienta con los mismos argumentos.",
    ],
  "Text-to-Speech Output": ["Lecture à voix haute", "Lectura en voz alta"],
  "Reads LLM responses aloud with TTS.": [
    "Lit les réponses des modèles à voix haute.",
    "Lee en voz alta las respuestas de los modelos.",
  ],
  "Enable Session Titles": [
    "Activer les titres de session",
    "Activar títulos de sesión",
  ],
  "Generates summary titles for each chat session after the first message, using the current Chat model.":
    [
      "Utilise le modèle de chat sélectionné pour générer un titre après le premier message de chaque session.",
      "Usa el modelo de chat actual para generar un título tras el primer mensaje de cada sesión.",
    ],
  "Format Markdown": ["Mettre en forme le Markdown", "Dar formato a Markdown"],
  "If off, shows responses as raw text.": [
    "Désactivez cette option pour afficher les réponses en texte brut.",
    "Desactiva esta opción para mostrar las respuestas como texto sin formato.",
  ],
  Appearance: ["Apparence", "Apariencia"],
  "Font Size": ["Taille du texte", "Tamaño de letra"],
  "Specifies base font size for UI elements.": [
    "Définit la taille de texte de base de l’interface.",
    "Define el tamaño de letra base de la interfaz.",
  ],
  Autocomplete: ["Saisie semi-automatique", "Autocompletado"],
  "Multiline Autocompletions": [
    "Suggestions multilignes",
    "Sugerencias multilínea",
  ],
  "Controls multiline completions for autocomplete.": [
    "Détermine si les suggestions peuvent couvrir plusieurs lignes.",
    "Controla si las sugerencias pueden abarcar varias líneas.",
  ],
  Auto: ["Automatique", "Automático"],
  Always: ["Toujours", "Siempre"],
  Never: ["Jamais", "Nunca"],
  "Autocomplete Timeout (ms)": [
    "Délai d’expiration des suggestions (ms)",
    "Tiempo de espera del autocompletado (ms)",
  ],
  "Maximum time in milliseconds for autocomplete request/retrieval.": [
    "Durée maximale en millisecondes pour obtenir une suggestion.",
    "Tiempo máximo en milisegundos para obtener una sugerencia.",
  ],
  "Autocomplete Debounce (ms)": [
    "Délai avant suggestion (ms)",
    "Retardo del autocompletado (ms)",
  ],
  "Minimum time in milliseconds to trigger an autocomplete request after a change.":
    [
      "Délai minimal en millisecondes entre une modification et une demande de suggestion.",
      "Tiempo mínimo en milisegundos entre un cambio y una solicitud de autocompletado.",
    ],
  "Disable autocomplete in files": [
    "Désactiver les suggestions pour certains fichiers",
    "Desactivar el autocompletado en archivos",
  ],
  "List of comma-separated glob pattern to disable autocomplete in matching files.":
    [
      "Liste de motifs glob, séparés par des virgules, désactivant les suggestions pour les fichiers correspondants.",
      "Lista de patrones glob separados por comas para desactivar el autocompletado en archivos coincidentes.",
    ],
  Experimental: ["Expérimental", "Experimental"],
  "Show Experimental Settings": [
    "Afficher les paramètres expérimentaux",
    "Mostrar configuración experimental",
  ],
  "Add Current File by Default": [
    "Ajouter le fichier actif par défaut",
    "Añadir el archivo actual de forma predeterminada",
  ],
  " the currently open file is added as context in every new conversation.": [
    "Ajoute le fichier ouvert au contexte de chaque nouvelle conversation.",
    "Añade el archivo abierto al contexto de cada conversación nueva.",
  ],
  "Enable experimental tools": [
    "Activer les outils expérimentaux",
    "Activar herramientas experimentales",
  ],
  " enables access to experimental tools that are still in development.": [
    "Donne accès aux outils expérimentaux en cours de développement.",
    "Da acceso a herramientas experimentales que aún están en desarrollo.",
  ],
  "Only use system message tools": [
    "Utiliser uniquement les outils du message système",
    "Usar solo las herramientas del mensaje de sistema",
  ],
  " Aivenue will not attempt to use native tool calling and will only use system message tools.":
    [
      "Aivenue utilise les outils définis dans le message système à la place des appels d’outils natifs.",
      "Aivenue usa las herramientas del mensaje de sistema en lugar de las llamadas nativas.",
    ],
  "@Codebase: use tool calling only": [
    "@Codebase : utiliser uniquement les appels d’outils",
    "@Codebase: usar solo llamadas a herramientas",
  ],
  " @codebase context provider will only use tool calling for code retrieval.":
    [
      "Le fournisseur de contexte @codebase récupère le code exclusivement par appel d’outils.",
      "El proveedor de contexto @codebase recupera código exclusivamente mediante llamadas a herramientas.",
    ],
  "Stream after tool rejection": [
    "Poursuivre la réponse après un refus d’outil",
    "Continuar la respuesta tras rechazar una herramienta",
  ],
  " streaming will continue after the tool call is rejected.": [
    "La réponse continue de s’afficher après le refus de l’appel d’outil.",
    "La respuesta sigue apareciendo después de rechazar la llamada a la herramienta.",
  ],
  "Get started with AI-powered coding by configuring your models": [
    "Configurez vos modèles pour commencer à programmer avec l’IA.",
    "Configura tus modelos para empezar a programar con IA.",
  ],
  "Configure your models": ["Configurer vos modèles", "Configurar tus modelos"],
  "Ask {model} about this codebase, or hand it a change.": [
    "Interrogez {model} sur ce code ou demandez-lui une modification.",
    "Pregunta a {model} sobre este código o pídele un cambio.",
  ],
  "Work with your own agents, like Claude Code or Codex, or any model you connect.":
    [
      "Travaillez avec vos agents, comme Claude Code ou Codex, ou avec tout modèle que vous connectez.",
      "Trabaja con tus agentes, como Claude Code o Codex, o con cualquier modelo que conectes.",
    ],
  "Continue the last chat": [
    "Reprendre la dernière conversation",
    "Continuar la última conversación",
  ],
  Back: ["Retour", "Volver"],
  Models: ["Modèles", "Modelos"],
  Rules: ["Règles", "Reglas"],
  Tools: ["Outils", "Herramientas"],
  Configs: ["Configurations", "Configuraciones"],
  Indexing: ["Indexation", "Indexación"],
  Context: ["Contexte", "Contexto"],
  Start: ["Commencer", "Empezar"],
  "Explain how this project is put together": [
    "Explique comment ce projet est organisé",
    "Explica cómo está organizado este proyecto",
  ],
  "Find bugs in my uncommitted changes": [
    "Trouve les bugs dans mes changements non validés",
    "Busca errores en mis cambios sin confirmar",
  ],
  "Write tests for the file I have open": [
    "Écris des tests pour le fichier ouvert",
    "Escribe pruebas para el archivo que tengo abierto",
  ],
  Settings: ["Paramètres", "Configuración"],
  Help: ["Aide", "Ayuda"],
  Language: ["Langue", "Idioma"],
  "Search past sessions": [
    "Rechercher dans les sessions",
    "Buscar sesiones anteriores",
  ],
  "Screen width too small": [
    "Écran trop étroit",
    "Pantalla demasiado estrecha",
  ],
  "To view settings, please expand the sidebar by dragging the left/right border":
    [
      "Pour afficher les paramètres, élargissez la barre latérale en faisant glisser son bord.",
      "Para ver la configuración, amplía la barra lateral arrastrando su borde.",
    ],
} satisfies Record<string, [string, string]>;

const LanguageContext = createContext<{
  language: Language;
  setLanguage: (language: Language) => void;
}>({ language: "en", setLanguage: () => {} });

const preferenceKey = "aivenue.language";

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguage] = useState(() => {
    try {
      return locale(localStorage.getItem(preferenceKey) ?? navigator.language);
    } catch {
      return locale(navigator.language);
    }
  });

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem(preferenceKey, language);
    } catch {
      // The current selection still applies when storage is disabled.
    }
  }, [language]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  const { language } = useContext(LanguageContext);
  return (source: keyof typeof messages) =>
    language === "en" ? source : messages[source][language === "fr" ? 0 : 1];
}

export function LanguageSetting() {
  const { language, setLanguage } = useContext(LanguageContext);
  const t = useTranslation();
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      {t("Language")}
      <select
        value={language}
        onChange={(event) => setLanguage(locale(event.target.value))}
      >
        {Object.entries(languages).map(([code, name]) => (
          <option key={code} value={code} lang={code}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
