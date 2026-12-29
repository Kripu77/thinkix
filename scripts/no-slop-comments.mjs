const MAX_LENGTH = 80;
const MAX_PER_FILE = 3;
const DIRECTIVE = /^\/?\s*(eslint-|@ts-|@vitest-|<reference )/;

export const noSlopComments = {
  meta: {
    type: 'suggestion',
    schema: [],
    messages: {
      block: 'Use names, not a comment block. If it is truly needed, write one // line.',
      stacked: 'One comment line at most. Let the code say the rest.',
      long: `Keep a comment within ${MAX_LENGTH} characters, or rename things until it is not needed.`,
      many: `At most ${MAX_PER_FILE} comments in a file. Keep only those whose removal would cause a bug.`,
    },
  },
  create: ({ sourceCode, report }) => ({
    Program() {
      const comments = sourceCode
        .getAllComments()
        .filter(({ type, value }) => type !== 'Shebang' && !DIRECTIVE.test(value));

      comments.forEach((comment, index) => {
        const { type, value, loc } = comment;
        const refuse = (messageId) => report({ loc, messageId });
        if (type === 'Block') refuse('block');
        else if (comments[index - 1]?.loc.end.line === loc.start.line - 1) refuse('stacked');
        else if (value.trim().length > MAX_LENGTH) refuse('long');
        else if (index >= MAX_PER_FILE) refuse('many');
      });
    },
  }),
};
