"""Two kinds of refusal: a bad input, and a real situation this version does not cover."""


class InputError(ValueError):
    """The input is missing, malformed or outside the allowed range."""

    kind = "input"

    def __init__(self, message, code="input"):
        super().__init__(message)
        self.message = message
        self.code = code


class Unsupported(InputError):
    """A real tax situation that version 1 deliberately does not compute."""

    kind = "unsupported"

    def __init__(self, code, message, rule=None):
        super().__init__(message, code)
        self.rule = rule
