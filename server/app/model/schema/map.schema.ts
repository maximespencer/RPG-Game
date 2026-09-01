import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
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

    @ApiProperty()
    @Prop({ required: true, type: Boolean })
    isVisible: boolean;

    @ApiProperty()
    @Prop({ required: true, type: String })
    image: string;

    @ApiProperty()
    @Prop({ default: () => new Date().toDateString() })
    lastModified: string;

    @ApiProperty()
    @Prop({ required: false, type: Object })
    board: Board;
}

export const mapSchema = SchemaFactory.createForClass(Map);