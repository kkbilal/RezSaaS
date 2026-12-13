using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace RezSaaS.Api.Configuration;

/// <summary>
/// Maps model-binding / JSON body failures (BadHttpRequestException) to a ProblemDetails
/// response with a stable errorCode instead of a 500 or a bodiless 400. The exception message
/// (which may quote parameter names or input) is not echoed to the client.
/// </summary>
public sealed class BadHttpRequestExceptionHandler : IExceptionHandler
{
    public const string InvalidRequestBodyErrorCode = "INVALID_REQUEST_BODY";
    public const string InvalidRequestErrorCode = "INVALID_REQUEST";

    private readonly IProblemDetailsService problemDetailsService;

    public BadHttpRequestExceptionHandler(IProblemDetailsService problemDetailsService)
    {
        this.problemDetailsService = problemDetailsService;
    }

    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        if (exception is not BadHttpRequestException badRequest)
        {
            return false;
        }

        int statusCode = badRequest.StatusCode is >= 400 and < 500
            ? badRequest.StatusCode
            : StatusCodes.Status400BadRequest;
        httpContext.Response.StatusCode = statusCode;

        ProblemDetails problemDetails = new()
        {
            Status = statusCode,
            Title = "İstek geçersiz.",
        };
        problemDetails.Extensions["errorCode"] = statusCode == StatusCodes.Status400BadRequest
            ? InvalidRequestBodyErrorCode
            : InvalidRequestErrorCode;

        return await problemDetailsService.TryWriteAsync(
            new ProblemDetailsContext
            {
                HttpContext = httpContext,
                ProblemDetails = problemDetails,
                Exception = exception,
            });
    }
}
