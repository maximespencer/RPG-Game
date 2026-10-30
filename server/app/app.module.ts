import { ActionModule } from '@app/modules/action/action.module';
import { AuthModule } from '@app/modules/auth/auth.module';
import { ChatboxModule } from '@app/modules/chatbox/chatbox.module';
import { CombatModule } from '@app/modules/combat/combat.module';
import { GameModule } from '@app/modules/game/game.module';
import { FriendshipsModule } from '@app/modules/friendships/friendships.module';
import { MapModule } from '@app/modules/map/map.module';
import { MovementModule } from '@app/modules/movement/movement.module';
import { RoomsModule } from '@app/modules/rooms/rooms.module';
import { SocketManagerModule } from '@app/modules/socket-manager/socket-manager.module';
import { TimerModule } from '@app/modules/timer/timer.module';
import { TurnModule } from '@app/modules/turn/turn.module';
import { UserStatisticsModule } from '@app/modules/user-statistics/user-statistics.module';
import { WaitingRoomModule } from '@app/modules/waiting-room/waiting-room.module';
import { WalletModule } from '@app/modules/wallet/wallet.module';
import { Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { MongooseModule } from '@nestjs/mongoose';
import { FlagTransferModule } from './modules/flag-transfer/flag-transfer.module';
import { StatsModule } from './modules/stats/stats.module';

@Module({
    imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        MongooseModule.forRootAsync({
            imports: [ConfigModule],
            inject: [ConfigService],
            useFactory: async (config: ConfigService) => ({
                uri: config.get<string>('DATABASE_CONNECTION_STRING'), // Loaded from .env
            }),
        }),
        EventEmitterModule.forRoot(),
        AuthModule,
        FriendshipsModule,
        MapModule,
        GameModule,
        TurnModule,
        ActionModule,
        WaitingRoomModule,
        RoomsModule,
        SocketManagerModule,
        MovementModule,
        CombatModule,
        TimerModule,
        ChatboxModule,
        FlagTransferModule,
        StatsModule,
        UserStatisticsModule,
        WalletModule,
    ],
    providers: [
        Logger,
    ],
})
export class AppModule {}
