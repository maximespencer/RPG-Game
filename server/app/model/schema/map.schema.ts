import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { MapState } from '@common/enums/map-state.enum';
import { Board } from '@common/interfaces/board.interface';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import { Document } from 'mongoose';

export type MapDocument = Map & Document;

@Schema({ versionKey: false })
export class Map {

    @ApiProperty()
    @Prop({ required: true, unique: true })
    name: string;

    @ApiProperty()
    @Prop({ required: true })
    description: string;

    @ApiProperty()
    @Prop({ required: true, type: String })
    size: BoardSize;

    @ApiProperty()
    @Prop({ required: true, type: String })
    mode: GameType;

    @ApiProperty({ enum: MapState })
    @Prop({ required: true, type: String, enum: Object.values(MapState), default: MapState.Private })
    state: MapState;

    @ApiProperty({ nullable: true })
    @Prop({ type: String, default: null, index: true })
    ownerId: string | null;

    @ApiProperty()
    @Prop({ required: true, type: String })
    image: string;

    @ApiProperty()
    @Prop({ default: () => new Date().toDateString() })
    lastModified: string;

    @ApiProperty()
    @Prop({ required: false, type: Object })
    board: Board;

    @Prop({ type: String, select: false })
    previewRevision?: string;

    @Prop({ type: Boolean, select: false })
    previewPending?: boolean;

    @Prop({ type: Number, select: false })
    previewAttempts?: number;

    @Prop({ type: Date, select: false })
    previewRetryAt?: Date;

    @Prop({ type: Date, select: false })
    previewLeaseUntil?: Date;

    @Prop({ type: String, select: false })
    previewLease?: string;
}

export const mapSchema = SchemaFactory.createForClass(Map);
mapSchema.index({ previewPending: 1, previewRetryAt: 1, previewLeaseUntil: 1 });
