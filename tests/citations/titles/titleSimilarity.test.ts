import { describe, expect, it } from "vitest";

import { SAME_WORK_THRESHOLD, titleSimilarity } from "../../../src/citations/titles/titleSimilarity.js";

function nameTheSameWork(oneTitle: string, otherTitle: string): boolean {
  return titleSimilarity(oneTitle, otherTitle) >= SAME_WORK_THRESHOLD;
}

describe("titleSimilarity", () => {
  it("ignores markup, accents, case and punctuation", () => {
    expect(
      titleSimilarity(
        "{BERT}: Pre-training of Deep \\emph{Bidirectional} Transformers",
        "BERT: pre-training of deep bidirectional transformers",
      ),
    ).toBe(1);
    expect(titleSimilarity("Caf\\'{e} society", "Café Society")).toBe(1);
  });

  it("accepts a title with its subtitle left off, but not a different work", () => {
    expect(
      titleSimilarity(
        "Deep residual learning for image recognition",
        "Deep residual learning for image recognition: a study",
      ),
    ).toBe(1);
    expect(
      titleSimilarity("Deep residual learning for image recognition", "Generative adversarial networks"),
    ).toBeLessThan(0.3);
  });

  it.each([
    ["On random graphs of Erd{\\H{o}}s and R{\\'e}nyi", "On Random Graphs of Erdős and Rényi"],
    ["The $\\alpha$-divergence", "The α-divergence"],
    ["The $\\beta$ function of quantum chromodynamics", "The beta function of quantum chromodynamics"],
    ["The science \\& art of cooking", "The Science &amp; Art of Cooking"],
    ['Na{\\"\\i}ve Bayes', "Naive Bayes"],
    ["Pretraining language models", "Pre-training Language Models"],
    ["Modeling the behavior of crowds", "Modelling the behaviour of crowds"],
    ["Structure of K$_2$O", "Structure of K<sub>2</sub>O"],
    ["A method for stochastic optimization", "Adam: A Method for Stochastic Optimization"],
    ["Evaluation of deep convolutional nerual networks", "Evaluation of deep convolutional neural networks"],
    [
      "An image is worth 16x16 words: transformers for image recognition at a large scale",
      "An Image is Worth 16x16 Words: Transformers for Image Recognition at Scale",
    ],
  ])("takes %s and %s for one work", (written, registered) => {
    expect(nameTheSameWork(written, registered)).toBe(true);
    expect(nameTheSameWork(registered, written)).toBe(true);
  });

  it.each([
    ["Attention is all you need", "Attention is not all you need: pure attention loses rank with depth"],
    ["Attention is all you need", "Attention is not all you need"],
    ["A survey of transfer learning", "A Survey on Deep Transfer Learning"],
    ["Deep learning for image recognition", "Deep learning for speech recognition"],
    ["Supervised learning of visual features", "Unsupervised learning of visual features"],
    ["Analysis of typical samples", "Analysis of atypical samples"],
    ["GPT-3 is a few-shot learner", "GPT-4 is a few-shot learner"],
  ])("does not take %s for %s", (written, registered) => {
    expect(nameTheSameWork(written, registered)).toBe(false);
    expect(nameTheSameWork(registered, written)).toBe(false);
  });
});
