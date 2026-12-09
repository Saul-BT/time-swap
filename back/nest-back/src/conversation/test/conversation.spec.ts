/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/require-await */
import {
    BadRequestException,
    ForbiddenException,
    NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Listing } from '../../listing/entities/listing.entity';
import { ListingStatus } from '../../listing/enums/listing-status.enum';
import { ContactPermissionService } from '../contact-permission.service';
import { ConversationService } from '../conversation.service';
import { Conversation } from '../entities/conversation.entity';
import { Message } from '../entities/message.entity';

// Sample users. Only id and name matter.
const ana = { id: 1, name: 'Ana' } as any; // owner of the listing
const beto = { id: 2, name: 'Beto' } as any; // the one who contacts
const carla = { id: 3, name: 'Carla' } as any; // a stranger

const activeListing = {
    id: 10,
    title: 'Guitar lessons',
    status: ListingStatus.ACTIVE,
    author: { id: 1 },
};

const existingConversation = {
    id: 100,
    listing: { id: 10, title: 'Guitar lessons' },
    requester: { id: 2, name: 'Beto' },
    owner: { id: 1, name: 'Ana' },
    createdAt: new Date('2026-11-06T10:00:00Z'),
};

describe('ConversationService', () => {
    let service: ConversationService;
    let conversationRepo: { findOne: jest.Mock; find: jest.Mock; save: jest.Mock; create: jest.Mock };
    let messageRepo: { find: jest.Mock; save: jest.Mock; create: jest.Mock };
    let listingRepo: { findOne: jest.Mock };
    let permission: { canStartConversation: jest.Mock };

    beforeEach(async () => {
        conversationRepo = {
            findOne: jest.fn(),
            find: jest.fn(),
            save: jest.fn(),
            create: jest.fn((x) => x),
        };
        messageRepo = { find: jest.fn(), save: jest.fn(), create: jest.fn((x) => x) };
        listingRepo = { findOne: jest.fn() };
        permission = { canStartConversation: jest.fn() };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ConversationService,
                { provide: getRepositoryToken(Conversation), useValue: conversationRepo },
                { provide: getRepositoryToken(Message), useValue: messageRepo },
                { provide: getRepositoryToken(Listing), useValue: listingRepo },
                { provide: ContactPermissionService, useValue: permission },
            ],
        }).compile();

        service = module.get(ConversationService);
    });

    describe('open', () => {
        it('throws 404 when the listing does not exist', async () => {
            listingRepo.findOne.mockResolvedValue(null);
            await expect(service.open({ listingId: 99 }, beto)).rejects.toThrow(NotFoundException);
        });

        it('throws 404 when the listing is not active', async () => {
            listingRepo.findOne.mockResolvedValue({ ...activeListing, status: ListingStatus.PAUSED });
            await expect(service.open({ listingId: 10 }, beto)).rejects.toThrow(NotFoundException);
        });

        it('does not allow contacting your own listing', async () => {
            listingRepo.findOne.mockResolvedValue(activeListing);
            await expect(service.open({ listingId: 10 }, ana)).rejects.toThrow(BadRequestException);
        });

        it('returns the same conversation without asking for permission if it already exists', async () => {
            listingRepo.findOne.mockResolvedValue(activeListing);
            conversationRepo.findOne.mockResolvedValue(existingConversation);

            const result = await service.open({ listingId: 10 }, beto);

            expect(result.id).toBe(100);
            expect(permission.canStartConversation).not.toHaveBeenCalled();
            expect(conversationRepo.save).not.toHaveBeenCalled();
        });

        it('throws 403 when there is no contact permission (ADR 0003)', async () => {
            listingRepo.findOne.mockResolvedValue(activeListing);
            conversationRepo.findOne.mockResolvedValue(null);
            permission.canStartConversation.mockResolvedValue(false);

            await expect(service.open({ listingId: 10 }, beto)).rejects.toThrow(ForbiddenException);
            expect(conversationRepo.save).not.toHaveBeenCalled();
        });

        it('creates the conversation when there is permission', async () => {
            listingRepo.findOne.mockResolvedValue(activeListing);
            // 1st lookup (does it exist?): no. 2nd (after saving): the new one.
            conversationRepo.findOne
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce(existingConversation);
            permission.canStartConversation.mockResolvedValue(true);
            conversationRepo.save.mockResolvedValue({ id: 100 });

            const result = await service.open({ listingId: 10 }, beto);

            expect(conversationRepo.save).toHaveBeenCalledTimes(1);
            expect(result.requester.id).toBe(2);
            expect(result.owner.id).toBe(1);
        });
    });

    describe('getMessages', () => {
        it('throws 404 when you are not a participant (does not reveal it exists)', async () => {
            conversationRepo.findOne.mockResolvedValue(null);
            await expect(service.getMessages(100, carla)).rejects.toThrow(NotFoundException);
            expect(messageRepo.find).not.toHaveBeenCalled();
        });

        it('returns the messages to a participant', async () => {
            conversationRepo.findOne.mockResolvedValue(existingConversation);
            messageRepo.find.mockResolvedValue([
                { id: 1, content: 'Hello', sender: { id: 2 }, createdAt: new Date() },
            ]);

            const result = await service.getMessages(100, beto);

            expect(result).toHaveLength(1);
            expect(result[0]).toEqual(
                expect.objectContaining({ senderId: 2, content: 'Hello', conversationId: 100 }),
            );
        });
    });

    describe('sendMessage', () => {
        it('throws 404 and saves nothing when you are not a participant', async () => {
            conversationRepo.findOne.mockResolvedValue(null);
            await expect(service.sendMessage(100, { content: 'Hello' }, carla)).rejects.toThrow(
                NotFoundException,
            );
            expect(messageRepo.save).not.toHaveBeenCalled();
        });

        it('saves the message with the sender from the token', async () => {
            conversationRepo.findOne.mockResolvedValue(existingConversation);
            messageRepo.save.mockResolvedValue({ id: 5, content: 'Hello', createdAt: new Date() });

            const result = await service.sendMessage(100, { content: 'Hello' }, beto);

            expect(messageRepo.create).toHaveBeenCalledWith({
                conversation: { id: 100 },
                sender: { id: 2 },
                content: 'Hello',
            });
            expect(result.senderId).toBe(2);
        });
    });
});