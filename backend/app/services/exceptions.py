class ExtractionUnavailableError(Exception):
    """The configured extraction service could not complete a request."""


class InvalidExtractionError(Exception):
    """The model returned output that does not match the extraction contract."""
