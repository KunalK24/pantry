type Interaction = {
  usage?: {
    total_input_tokens?: number;
    total_output_tokens?: number;
    total_thought_tokens?: number;
  };
};

/** Token counts for a Gemini call, so logs can show what an import costs. */
export function aiUsageFields(interaction: Interaction) {
  return {
    inputTokens: interaction.usage?.total_input_tokens,
    outputTokens: interaction.usage?.total_output_tokens,
    thoughtTokens: interaction.usage?.total_thought_tokens,
  };
}

/** Costs are in micros, which are millionths of a US dollar. */
export type AiCharge = { costMicros: number; inputTokens: number; outputTokens: number };

/**
 * Gemini 3.8 Flash prices from January 1, 2027: $1.50 and $7.50 per million tokens.
 * Update these when GEMINI_MODEL or Google's prices change.
 */
const INPUT_TOKEN_MICROS = 1.5;
const OUTPUT_TOKEN_MICROS = 7.5;
/** What one image counts as at the default resolution, and one second of video with sound. */
const IMAGE_TOKENS = 1_120;
const VIDEO_TOKENS_PER_SECOND = 92;
/** A call that never answers reports no usage, so its output is judged by how long it ran. */
const OUTPUT_TOKENS_PER_SECOND = 160;

const NO_CHARGE: AiCharge = { costMicros: 0, inputTokens: 0, outputTokens: 0 };
/** One page on Firecrawl's $19 plan of 15,000 pages. */
export const FIRECRAWL_PAGE_CHARGE: AiCharge = { ...NO_CHARGE, costMicros: 1_267 };

function tokenCharge(inputTokens: number, outputTokens: number): AiCharge {
  return {
    costMicros: Math.ceil(inputTokens * INPUT_TOKEN_MICROS + outputTokens * OUTPUT_TOKEN_MICROS),
    inputTokens,
    outputTokens,
  };
}

/** Adds up what one import costs. */
export function createUsageMeter() {
  const charges: (() => AiCharge)[] = [];
  return {
    add(charge: AiCharge) {
      charges.push(() => charge);
    },
    /**
     * Counts a Gemini call before it is made, since one that times out can still be billed.
     * Call `answered` or `failed` to replace the guess.
     */
    startGeminiCall({ textLength = 0, imageCount = 0, videoSeconds = 0 }: {
      textLength?: number;
      imageCount?: number;
      videoSeconds?: number;
    }) {
      const inputTokens = Math.ceil(textLength / 2) + imageCount * IMAGE_TOKENS + videoSeconds * VIDEO_TOKENS_PER_SECOND;
      const startedAt = Date.now();
      const index = charges.push(() =>
        tokenCharge(inputTokens, Math.ceil((Date.now() - startedAt) / 1000 * OUTPUT_TOKENS_PER_SECOND))) - 1;
      return {
        answered({ usage }: Interaction) {
          if (usage?.total_input_tokens !== undefined) {
            // Thinking is billed as output but counted apart from it.
            const charge = tokenCharge(
              usage.total_input_tokens,
              (usage.total_output_tokens ?? 0) + (usage.total_thought_tokens ?? 0),
            );
            charges[index] = () => charge;
          }
        },
        failed() {
          charges[index] = () => NO_CHARGE;
        },
      };
    },
    total(): AiCharge {
      return charges.map((getCharge) => getCharge()).reduce((sum, charge) => ({
        costMicros: sum.costMicros + charge.costMicros,
        inputTokens: sum.inputTokens + charge.inputTokens,
        outputTokens: sum.outputTokens + charge.outputTokens,
      }), NO_CHARGE);
    },
  };
}

export type UsageMeter = ReturnType<typeof createUsageMeter>;
