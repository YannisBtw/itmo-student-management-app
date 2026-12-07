package ru.itmo.weblab3.resource;

import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import ru.itmo.weblab3.config.ConfigKeys;
import ru.itmo.weblab3.config.ConfigProvider;
import ru.itmo.weblab3.security.Public;
import ru.itmo.weblab3.service.OutboxService;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@Public
@Path("/internal/events")
@Produces(MediaType.APPLICATION_JSON)
public class InternalEventResource {

    @Inject
    private OutboxService outboxService;

    private void verifyToken(String token) {

        String expected = ConfigProvider.get(
                ConfigKeys.INTERNAL_SERVICE_TOKEN
        );

        if (expected == null || expected.isBlank()) {
            throw new ForbiddenException(
                    "Internal service token is not configured"
            );
        }

        if (token == null || !MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                token.getBytes(StandardCharsets.UTF_8)
        )) {
            throw new ForbiddenException(
                    "Invalid internal service token"
            );
        }
    }

    @GET
    public Response getPendingEvents(
            @HeaderParam("X-Internal-Token")
            String token,

            @DefaultValue("100")
            @QueryParam("limit")
            int limit
    ) {
        verifyToken(token);

        if (limit < 1 || limit > 100) {
            throw new BadRequestException(
                    "Limit must be between 1 and 100"
            );
        }

        return Response.ok(
                outboxService.findPendingEvents(limit).toString(),
                MediaType.APPLICATION_JSON
        ).build();
    }

    @POST
    @Path("/{id}/ack")
    public Response acknowledgeEvent(
            @HeaderParam("X-Internal-Token")
            String token,

            @PathParam("id")
            Long historyId
    ) {
        verifyToken(token);

        if (historyId == null || historyId <= 0) {
            throw new BadRequestException(
                    "Invalid history ID"
            );
        }

        outboxService.acknowledge(historyId);

        return Response.noContent().build();
    }
}