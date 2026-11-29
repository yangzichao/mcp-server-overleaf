// Replaces each {{name}} in a site template and refuses to publish one left unfilled.
export function fillTemplatePlaceholders(templateText, placeholderValues, templateName) {
  let filledText = templateText;
  for (const [placeholderName, value] of Object.entries(placeholderValues)) {
    filledText = filledText.replaceAll(`{{${placeholderName}}}`, value);
  }
  const unfilledPlaceholder = /\{\{\w+\}\}/.exec(filledText);
  if (unfilledPlaceholder) {
    throw new Error(`${templateName} still has an unfilled ${unfilledPlaceholder[0]}`);
  }
  return filledText;
}
