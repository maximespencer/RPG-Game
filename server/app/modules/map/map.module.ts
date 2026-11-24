import { MapController } from '@app/controllers/map/map.controller';
import { AuthModule } from '@app/modules/auth/auth.module';
import { Map, mapSchema } from '@app/model/schema/map.schema';
import { MapService } from '@app/services/map/map.service';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MapGateway } from '@app/gateway/map/map.gateway';
import { MapPreviewService } from '@app/services/map-preview/map-preview.service';

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: Map.name, schema: mapSchema },
        ]),
        AuthModule,
    ],
    controllers: [MapController],
    providers: [MapService, MapGateway, MapPreviewService],
    exports: [MapService],
})
export class MapModule {}
