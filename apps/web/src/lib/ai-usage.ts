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
