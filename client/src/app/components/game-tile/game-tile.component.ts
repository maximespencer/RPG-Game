import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { NgClass } from '@angular/common';
import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { MatMenuModule } from '@angular/material/menu';
import { isTileEmpty } from '@app/classes-and-functions/tile-helper-function/tile-items-empty';
import { TileInfoMenuComponent } from '@app/components/tile-info-menu/tile-info-menu.component';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { TileService } from '@app/services/tile-service/tile.service';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { ObjectItem } from '@common/interfaces/object.interface';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-game-tile',
  standalone: true,
  imports: [MatMenuModule, NgClass],
  templateUrl: './game-tile.component.html',
  styleUrl: './game-tile.component.scss'
})
/**
 * Implements rendering of tiles in game board
 */
export class GameTileComponent implements OnInit, OnDestroy {

  @Input() tile!: GameTile;

  protected tileType = TileType;
  protected displayInfo: boolean = false;
  private static readonly infoDisplayTimeout = 2000;
  protected isActiveSanctuary = false;
  private static currentOverlayRef: OverlayRef | null = null;
  private static closeTimeoutId: number | null = null;
  private subscriptions: Subscription = new Subscription();

  constructor(
    protected tileService: TileService,
    protected objectItemService: ObjectItemService,
    private overlay: Overlay,
    private gameCoordinator: GameCoordinatorService,
  ) {}
  ngOnInit() {
    this.setupSubscriptions();
  }

  private setupSubscriptions() {

    this.subscriptions.add(
      this.gameCoordinator.sanctuaryStates$.subscribe((states) => {

        if (!this.tile || !states) {
          return;
        }

        const sanctuaryId = this.tileService.getSanctuaryId(this.tile);
        const state = states[sanctuaryId];
        let sanctuaryUsedByPlayer = false;

        if (this.tileService.hasSanctuary(this.tile))
          sanctuaryUsedByPlayer = this.gameCoordinator.hasUsedSameTypeSanctuary(
            this.tile.items.find(item => !!item.sanctuaryId)?.type
          );
        this.isActiveSanctuary = sanctuaryUsedByPlayer || (state ? state.active : false);
      })
    );
  }

  ngOnDestroy() {
    this.subscriptions.unsubscribe();
    this.isActiveSanctuary = false;
  }
  protected getAvatarImage(tile: GameTile): string {
    return this.tileService.getAvatarUrl(tile);
  }


  protected getItemImage(item: ObjectItem) {
    return item.imagePathSanctuary
      ?? this.objectItemService.getObjectImage(item.type)
      ?? this.tileService.getTileImage(this.tile);
  }

  protected onTileRightClick(event: MouseEvent, tileElement: HTMLElement): void {
    event.preventDefault();

    const tile = this.tile;
    const isValidJumpTile =
      tile.type !== TileType.ClosedDoor &&
      tile.type !== TileType.Wall &&
      !this.tileService.isTileOccupied(tile) &&
      !this.tileService.hasSanctuary(tile);

    if (this.gameCoordinator.isDebugMode && isValidJumpTile && this.gameCoordinator.isMyTurn) return;

    this.createInfoMenu(tileElement);
  }

  private createInfoMenu(tileElement: HTMLElement): void {
    if (GameTileComponent.closeTimeoutId !== null) {
      clearTimeout(GameTileComponent.closeTimeoutId);
      GameTileComponent.closeTimeoutId = null;
    }

    if (GameTileComponent.currentOverlayRef) {
      GameTileComponent.currentOverlayRef.dispose();
      GameTileComponent.currentOverlayRef = null;
    }

    const positionStrategy = this.overlay.position()
      .flexibleConnectedTo(tileElement)
      .withPositions([
        {
          originX: 'center',
          originY: 'top',
          overlayX: 'center',
          overlayY: 'bottom',
          offsetY: -5,
        },
        {
          originX: 'center',
          originY: 'bottom',
          overlayX: 'center',
          overlayY: 'top',
          offsetY: 5,
        },
      ]);

    const overlayRef = this.overlay.create({
      positionStrategy,
      hasBackdrop: false,
      scrollStrategy: this.overlay.scrollStrategies.close(),
    });

    GameTileComponent.currentOverlayRef = overlayRef;

    const portal = new ComponentPortal(TileInfoMenuComponent);
    const componentRef = overlayRef.attach<TileInfoMenuComponent>(portal);
    componentRef.instance.tile = this.tile;

    GameTileComponent.closeTimeoutId = window.setTimeout(() => {
      if (GameTileComponent.currentOverlayRef === overlayRef) {
        GameTileComponent.currentOverlayRef.dispose();
        GameTileComponent.currentOverlayRef = null;
        GameTileComponent.closeTimeoutId = null;
      }
    }, GameTileComponent.infoDisplayTimeout);
  }

  /** 
   *  Calls handleActionOnTile
   */
  protected onTileLeftClick() {
    if (this.isActiveSanctuary) {
      return; // do nothing if sanctuary is active
    }
    this.gameCoordinator.handleActionOnTile(this.tile);
  }


  protected hasItem(tile: GameTile): boolean {
    return !isTileEmpty(tile);
  }

  getTeleportationBadge(): number | null {
    return this.tile.teleportationData?.pairIndex ?? null;
  }

  protected shouldHighlightStartingPoint(item: ObjectItem): boolean {
    if (item.type !== ObjectType.StartingPoint) return false;

    const flagHolder = this.gameCoordinator.players.find(player => player.hasFlag);
    if (!flagHolder || !flagHolder.initPosition) return false;

    return (
      this.tile.position.x === flagHolder.initPosition.x &&
      this.tile.position.y === flagHolder.initPosition.y
    );
  }
}
